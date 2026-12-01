import mock from "../mock/mock-data.json";

/*
  Fake mode only: the "me" record for whoever is logged in, so each role sees
  sensible data. Built from mock.me (students) and mock.meCaptain (captains).
  Changes made in fake mode (new password, location, documents) live in memory
  until the page reloads, like any fake write.
*/

const overrides = {};

const currentUser = () => {
  try {
    return JSON.parse(localStorage.getItem("user"));
  } catch {
    return null;
  }
};

export function fakeMe() {
  const user = currentUser() || mock.login.user;
  const isCaptainOnly = user.roles.includes("captain") && !user.roles.includes("student");
  const base = structuredClone(isCaptainOnly || user.roles.includes("head") ? mock.meCaptain : mock.me);
  return { ...base, id: user.id, fullName: user.fullName, roles: user.roles, ...(overrides[user.id] || {}) };
}

export function updateFakeMe(patch, userId = currentUser()?.id) {
  overrides[userId] = { ...(overrides[userId] || {}), ...patch };
}
