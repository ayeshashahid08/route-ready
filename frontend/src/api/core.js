// Shared helper. Each owner's api file (auth.js, head.js, student.js ...) imports from here.
// Fake data is used only when VITE_USE_MOCK=true in frontend/.env.
export const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true';
const BASE = import.meta.env.VITE_API_URL || 'http://localhost:3000';

// Pretend the network takes a moment, so loading states can be tested.
export const delay = (data) => new Promise((resolve) => setTimeout(() => resolve(data), 300));

// One place that talks to the server: adds the token, parses JSON, throws on errors.
export async function request(path, options = {}) {
  const token = localStorage.getItem('token');
  const res = await fetch(BASE + path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  const body = await res.json().catch(() => ({}));

  // The login expired (tokens last 8 hours) or the account was switched off:
  // forget it and go back to the login page instead of showing errors everywhere.
  if (res.status === 401 && body.code === 'UNAUTHENTICATED' && token) {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.assign('/login');
  }

  if (!res.ok) {
    const err = new Error(body.error || 'Request failed');
    err.code = body.code;
    err.status = res.status;
    throw err;
  }
  return body;
}
