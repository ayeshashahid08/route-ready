import { USE_MOCK, delay, request } from "./core";
import mock from "../mock/mock-data.json";

/*
  Head admin calls (docs/API.md section 7): users, vans, captain documents, leaves.
  For B's head screens. Fake mode keeps copies of the mock lists in memory, so
  adding and editing visibly works until the page reloads.
*/

const fake = {
  users: structuredClone(mock.adminUsers),
  vans: structuredClone(mock.adminVans),
  docs: structuredClone(mock.adminDocuments),
  leaves: structuredClone(mock.adminLeaves),
};
let nextId = 1000;
const fail = (message) => Promise.reject(new Error(message));
const json = (method, body) => ({ method, body: body === undefined ? undefined : JSON.stringify(body) });
const query = (params) => {
  const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ""));
  return q.toString() ? `?${q}` : "";
};

// ---------- Users ----------

/** GET /api/admin/users?role=&q=&active= -> [user] (see mock.adminUsers) */
export const getUsers = ({ role, q, active } = {}) => {
  if (USE_MOCK) {
    const text = (q || "").toLowerCase();
    return delay(
      fake.users.filter(
        (u) =>
          (!role || u.roles.includes(role)) &&
          (active === undefined || u.isActive === active) &&
          (!text || u.fullName.toLowerCase().includes(text) || u.phone.includes(text))
      )
    );
  }
  return request(`/api/admin/users${query({ role, q, active })}`);
};

/** POST /api/admin/users { fullName, phone, email, roles, tempPassword } -> user. 409 if the phone exists. */
export const createUser = ({ fullName, phone, email = null, roles, tempPassword }) => {
  if (USE_MOCK) {
    if (fake.users.some((u) => u.phone === phone)) return fail("A user with this phone or email already exists");
    const user = {
      id: nextId++, fullName, phone, email, roles, isActive: true, mustChangePassword: true, locationSet: false,
      captain: roles.includes("captain")
        ? { verificationStatus: null, licenceExpiry: null, licenceExpiresInDays: null, van: null, unavailableShifts: [] }
        : null,
    };
    fake.users.push(user);
    return delay(structuredClone(user));
  }
  return request("/api/admin/users", json("POST", { fullName, phone, email, roles, tempPassword }));
};

/** PATCH /api/admin/users/:id  { fullName?, email?, roles?, isActive?, unavailableShifts? } -> user */
export const updateUser = (id, changes) => {
  if (USE_MOCK) {
    const u = fake.users.find((x) => x.id === id);
    if (!u) return fail("User not found");
    const { unavailableShifts, ...rest } = changes;
    Object.assign(u, rest);
    if (unavailableShifts && u.captain) u.captain.unavailableShifts = [...unavailableShifts].sort();
    return delay(structuredClone(u));
  }
  return request(`/api/admin/users/${id}`, json("PATCH", changes));
};

/** POST /api/admin/users/:id/reset-password { tempPassword } -> { ok: true } */
export const resetPassword = (id, tempPassword) =>
  USE_MOCK ? delay({ ok: true }) : request(`/api/admin/users/${id}/reset-password`, json("POST", { tempPassword }));

// ---------- Vans ----------

/** GET /api/admin/vans -> [{ vanId, plate, capacity, ownership, isActive, captain }] */
export const getVans = () => (USE_MOCK ? delay(structuredClone(fake.vans)) : request("/api/admin/vans"));

/** POST /api/admin/vans { plate, capacity, ownership, captainId } -> van */
export const createVan = ({ plate, capacity, ownership, captainId = null }) => {
  if (USE_MOCK) {
    const captain = captainId ? fake.users.find((u) => u.id === captainId) : null;
    const van = {
      vanId: nextId++, plate: plate.toUpperCase(), capacity, ownership, isActive: true,
      captain: captain ? { id: captain.id, fullName: captain.fullName } : null,
    };
    fake.vans.push(van);
    return delay(structuredClone(van));
  }
  return request("/api/admin/vans", json("POST", { plate, capacity, ownership, captainId }));
};

/** PATCH /api/admin/vans/:vanId { capacity?, ownership?, captainId? (null = none), isActive? } -> van */
export const updateVan = (vanId, changes) => {
  if (USE_MOCK) {
    const v = fake.vans.find((x) => x.vanId === vanId);
    if (!v) return fail("Van not found");
    const { captainId, ...rest } = changes;
    Object.assign(v, rest);
    if (captainId !== undefined) {
      const c = fake.users.find((u) => u.id === captainId);
      v.captain = c ? { id: c.id, fullName: c.fullName } : null;
    }
    return delay(structuredClone(v));
  }
  return request(`/api/admin/vans/${vanId}`, json("PATCH", changes));
};

// ---------- Captain documents ----------

/** GET /api/admin/captain-documents?status= -> [{ captain, cnic, licenceNo, licenceExpiry, ... }] */
export const getCaptainDocuments = (status) =>
  USE_MOCK
    ? delay(fake.docs.filter((d) => !status || d.verificationStatus === status))
    : request(`/api/admin/captain-documents${query({ status })}`);

function fakeDecide(captainId, verificationStatus, reason = null) {
  const d = fake.docs.find((x) => x.captain.id === captainId);
  if (!d) return fail("This captain has no documents");
  Object.assign(d, { verificationStatus, rejectionReason: reason });
  return delay({ verificationStatus });
}

/** POST /api/admin/captain-documents/:captainId/verify -> { verificationStatus: "verified" } */
export const verifyDocuments = (captainId) =>
  USE_MOCK
    ? fakeDecide(captainId, "verified")
    : request(`/api/admin/captain-documents/${captainId}/verify`, json("POST"));

/** POST /api/admin/captain-documents/:captainId/reject { reason } -> { verificationStatus: "rejected" } */
export const rejectDocuments = (captainId, reason) =>
  USE_MOCK
    ? fakeDecide(captainId, "rejected", reason)
    : request(`/api/admin/captain-documents/${captainId}/reject`, json("POST", { reason }));

// ---------- Leaves ----------

/** GET /api/admin/leaves?from=&to= -> [{ leaveId, captain, date, shiftCode, reason }] */
export const getLeaves = ({ from, to } = {}) =>
  USE_MOCK ? delay(structuredClone(fake.leaves)) : request(`/api/admin/leaves${query({ from, to })}`);

/**
 * POST /api/admin/leaves { captainId, date, shiftCode (null = whole day), reason }
 * -> { leave, affectedPlans: [{ planId, shiftCode, status }] }
 */
export const createLeave = ({ captainId, date, shiftCode = null, reason = null }) => {
  if (USE_MOCK) {
    const c = fake.users.find((u) => u.id === captainId);
    const leave = { leaveId: nextId++, captain: { id: captainId, fullName: c?.fullName ?? "Captain" }, date, shiftCode, reason };
    fake.leaves.push(leave);
    return delay({ leave, affectedPlans: [] });
  }
  return request("/api/admin/leaves", json("POST", { captainId, date, shiftCode, reason }));
};

/** DELETE /api/admin/leaves/:leaveId -> { ok: true } */
export const deleteLeave = (leaveId) => {
  if (USE_MOCK) {
    fake.leaves = fake.leaves.filter((l) => l.leaveId !== leaveId);
    return delay({ ok: true });
  }
  return request(`/api/admin/leaves/${leaveId}`, json("DELETE"));
};
