import { USE_MOCK, delay, request } from "./core";
import mock from "../mock/mock-data.json";

/*
  Inbox calls (docs/API.md section 6). Used by every role.
  In fake mode a copy of mock.notifications is kept in memory, so marking
  items as read really changes the list and the unread count while testing.
*/

let fake = structuredClone(mock.notifications);

const fakeSnapshot = () => ({
  unreadCount: fake.items.filter((n) => !n.isRead).length,
  items: [...fake.items].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
});

/** GET /api/me/notifications?limit=50 -> { unreadCount, items: [{ id, message, planId, isRead, createdAt }] } */
export const getNotifications = (limit = 50) =>
  USE_MOCK ? delay(fakeSnapshot()) : request(`/api/me/notifications?limit=${limit}`);

/** POST /api/me/notifications/:id/read -> { ok: true } */
export const markRead = (id) => {
  if (USE_MOCK) {
    fake = { ...fake, items: fake.items.map((n) => (n.id === id ? { ...n, isRead: true } : n)) };
    return delay({ ok: true });
  }
  return request(`/api/me/notifications/${id}/read`, { method: "POST" });
};

/** POST /api/me/notifications/read-all -> { ok: true } */
export const markAllRead = () => {
  if (USE_MOCK) {
    fake = { ...fake, items: fake.items.map((n) => ({ ...n, isRead: true })) };
    return delay({ ok: true });
  }
  return request("/api/me/notifications/read-all", { method: "POST" });
};
