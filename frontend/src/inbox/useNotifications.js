import { useCallback, useEffect, useRef, useState } from "react";
import { getNotifications, markAllRead, markRead } from "../api/inbox";

const POLL_MS = 30_000; // the contract asks for a refresh every 30 seconds

/*
  Loads the inbox and keeps the unread count fresh.
  Marking read updates the screen straight away, then tells the server.
*/
export default function useNotifications() {
  const [data, setData] = useState({ unreadCount: 0, items: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const alive = useRef(true);

  // Loads the inbox. State only changes when the answer arrives.
  const refresh = useCallback(
    () =>
      getNotifications(50)
        .then((res) => {
          if (!alive.current) return;
          setData(res);
          setError("");
          setLoading(false);
        })
        .catch((err) => {
          if (!alive.current) return;
          // First login: the server answers 403 until the password is changed.
          // That is not a failure, the inbox is simply empty for now.
          if (err.code === "PASSWORD_CHANGE_REQUIRED") {
            setLoading(false);
            return;
          }
          setError("Couldn’t load notifications.");
          setLoading(false);
        }),
    []
  );

  useEffect(() => {
    alive.current = true;
    refresh();
    const timer = setInterval(() => {
      if (!document.hidden) refresh(); // skip while the tab is in the background
    }, POLL_MS);
    return () => {
      alive.current = false;
      clearInterval(timer);
    };
  }, [refresh]);

  const readOne = useCallback(
    async (id) => {
      setData((d) => {
        const target = d.items.find((n) => n.id === id);
        if (!target || target.isRead) return d;
        return {
          unreadCount: Math.max(0, d.unreadCount - 1),
          items: d.items.map((n) => (n.id === id ? { ...n, isRead: true } : n)),
        };
      });
      try {
        await markRead(id);
      } catch {
        refresh(); // put the real state back if the server said no
      }
    },
    [refresh]
  );

  const readAll = useCallback(async () => {
    setData((d) => ({ unreadCount: 0, items: d.items.map((n) => ({ ...n, isRead: true })) }));
    try {
      await markAllRead();
    } catch {
      refresh();
    }
  }, [refresh]);

  return { ...data, loading, error, refresh, readOne, readAll };
}
