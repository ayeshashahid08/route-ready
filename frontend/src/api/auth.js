import { USE_MOCK, delay, request } from "./core";
import mock from "../mock/mock-data.json";
import { fakeMe, updateFakeMe } from "./fakeMe";

/*
  Auth and "me" calls (docs/API.md section 1).

  Fake mode, so every role can be tested without the backend.
  Phones match the backend's seed data:
    +923000000001           -> Hamid Head   (head + captain)
    +923000000002 / ...0003 -> a captain
    +923120000001           -> a NEW student (must change password, no location yet)
    +923120000002           -> a NEW captain (must change password, no documents yet)
    any other phone         -> Student 01 (mock.login)
  Password "wrong" -> the "incorrect details" error, to test that message.
*/

const fakeUsers = {
  "+923000000001": { id: 1, fullName: "Hamid Head", roles: ["head", "captain"] },
  "+923000000002": { id: 2, fullName: "Imran Captain", roles: ["captain"] },
  "+923000000003": { id: 3, fullName: "Bilal Captain", roles: ["captain"] },
  "+923120000001": { id: 30, fullName: "New Student", roles: ["student"], isNew: true },
  "+923120000002": { id: 31, fullName: "New Captain", roles: ["captain"], isNew: true },
};

async function fakeLogin(phone, password) {
  await delay(null);
  if (password === "wrong") {
    throw new Error("That phone number or password is incorrect.");
  }
  const known = fakeUsers[phone];
  if (!known) return mock.login;
  const { isNew, ...user } = known;
  if (isNew) {
    updateFakeMe(
      { phone, mustChangePassword: true, locationSet: false, location: null, licenceExpiresInDays: null },
      user.id
    );
  }
  return { ...mock.login, mustChangePassword: Boolean(isNew), user };
}

/** POST /api/auth/login. Resolves to { token, mustChangePassword, user }. */
export const login = (phone, password) =>
  USE_MOCK
    ? fakeLogin(phone, password)
    : request("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ phone, password }),
      });

/** POST /api/auth/change-password -> { ok: true }. New password: 8+ characters, different from the old one. */
export const changePassword = (currentPassword, newPassword) => {
  if (USE_MOCK) {
    if (currentPassword === "wrong") return Promise.reject(new Error("Your current password is incorrect."));
    updateFakeMe({ mustChangePassword: false });
    return delay({ ok: true });
  }
  return request("/api/auth/change-password", {
    method: "POST",
    body: JSON.stringify({ currentPassword, newPassword }),
  });
};

/**
 * GET /api/me -> { id, fullName, phone, email, roles, mustChangePassword, locationSet,
 * location, licenceExpiresInDays (captains only) }
 */
export const getMe = () => (USE_MOCK ? delay(fakeMe()) : request("/api/me"));
