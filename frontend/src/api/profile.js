import { USE_MOCK, delay, request } from "./core";
import { fakeMe, updateFakeMe } from "./fakeMe";

/* Home location and captain documents (docs/API.md section 1). */

const fakeDocs = {}; // fake mode: documents saved this session, by user id

/** PUT /api/me/location  { lat, lng, mapsUrl?, addressNote? } -> { ok: true } */
export const saveLocation = ({ lat, lng, mapsUrl = null, addressNote = null }) => {
  if (USE_MOCK) {
    updateFakeMe({ locationSet: true, location: { lat, lng, mapsUrl, addressNote } });
    return delay({ ok: true });
  }
  return request("/api/me/location", {
    method: "PUT",
    body: JSON.stringify({ lat, lng, mapsUrl, addressNote }),
  });
};

/*
  POST /api/location/parse-maps-link  { url } -> { lat, lng }. Saves nothing.
  Fake mode reads coordinates written in the link itself (e.g. "@31.48,74.30"
  or "?q=31.48,74.30"). Short maps.app.goo.gl links need the real backend.
*/
export const parseMapsLink = (url) => {
  if (USE_MOCK) {
    const m = url.match(/(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/);
    if (!m) return Promise.reject(new Error("We couldn’t find a location in that link."));
    return delay({ lat: Number(m[1]), lng: Number(m[2]) });
  }
  return request("/api/location/parse-maps-link", { method: "POST", body: JSON.stringify({ url }) });
};

/** PUT /api/me/captain-documents  { cnic, licenceNo, licenceExpiry } -> { verificationStatus: "pending" } */
export const saveCaptainDocuments = ({ cnic, licenceNo, licenceExpiry }) => {
  if (USE_MOCK) {
    const days = Math.round((new Date(licenceExpiry) - new Date()) / 86400000);
    updateFakeMe({ licenceExpiresInDays: days });
    fakeDocs[fakeMe().id] = {
      cnicLast4: cnic.slice(-4),
      licenceNoLast4: licenceNo.slice(-4),
      licenceExpiry,
      verificationStatus: "pending",
      rejectionReason: null,
    };
    return delay({ verificationStatus: "pending" });
  }
  return request("/api/me/captain-documents", {
    method: "PUT",
    body: JSON.stringify({ cnic, licenceNo, licenceExpiry }),
  });
};

/**
 * GET /api/me/captain-documents -> { cnicLast4, licenceNoLast4, licenceExpiry,
 * verificationStatus, rejectionReason }. Never returns full numbers.
 */
export const getCaptainDocuments = () => {
  if (USE_MOCK) {
    const me = fakeMe();
    const fallback =
      me.licenceExpiresInDays === null
        ? null
        : {
            cnicLast4: "N-1",
            licenceNoLast4: "C-1",
            licenceExpiry: new Date(Date.now() + me.licenceExpiresInDays * 86400000).toISOString().slice(0, 10),
            verificationStatus: "verified",
            rejectionReason: null,
          };
    return delay(fakeDocs[me.id] || fallback);
  }
  return request("/api/me/captain-documents");
};
