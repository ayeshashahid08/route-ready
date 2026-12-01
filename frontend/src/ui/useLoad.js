import { useCallback, useEffect, useRef, useState } from "react";
import friendlyError from "./errors";

/*
  Loads data for a screen:
    const { data, loading, error, reload, setData } = useLoad(() => getRides(a, b), [a, b]);
  - loading is true until the answer for the current inputs arrives, and while reloading
  - error holds a message to show, with reload() for "Try again"
  - setData lets a screen update what it shows after a save
*/
const message = (err) =>
  friendlyError(err);

export default function useLoad(fetcher, deps = []) {
  const key = JSON.stringify(deps);
  const [state, setState] = useState({ key: null, data: null, error: "" });
  const [reloading, setReloading] = useState(false);
  const fetcherRef = useRef(fetcher);
  const latest = useRef(0);

  useEffect(() => {
    fetcherRef.current = fetcher;
  });

  useEffect(() => {
    const id = ++latest.current;
    fetcherRef
      .current()
      .then((data) => id === latest.current && setState({ key, data, error: "" }))
      .catch((err) => id === latest.current && setState((s) => ({ key, data: s.data, error: message(err) })));
  }, [key]);

  const reload = useCallback(() => {
    const id = ++latest.current;
    setReloading(true);
    return fetcherRef
      .current()
      .then((data) => id === latest.current && setState((s) => ({ key: s.key, data, error: "" })))
      .catch((err) => id === latest.current && setState((s) => ({ ...s, error: message(err) })))
      .finally(() => setReloading(false));
  }, []);

  const setData = useCallback((updater) => {
    setState((s) => ({ ...s, data: typeof updater === "function" ? updater(s.data) : updater }));
  }, []);

  return {
    data: state.key === key ? state.data : null,
    loading: state.key !== key || reloading,
    error: state.key === key ? state.error : "",
    reload,
    setData,
  };
}
