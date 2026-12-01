const { z } = require('zod');
const pool = require('../db');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const parse = require('../utils/validate');
const { encrypt, decrypt } = require('../utils/crypto');
const { isValidDate } = require('../utils/time');
const { audit } = require('../utils/record');

// ---------- Home location ----------

const locationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  mapsUrl: z.string().trim().max(500).url().nullish(),
  addressNote: z.string().trim().max(255).nullish(),
});

exports.updateLocation = asyncHandler(async (req, res) => {
  const { lat, lng, mapsUrl, addressNote } = parse(locationSchema, req.body);
  await pool.query(
    `UPDATE users SET home_lat = ?, home_lng = ?, maps_url = ?, address_note = ?,
            location_updated_at = CURRENT_TIMESTAMP
     WHERE user_id = ?`,
    [lat, lng, mapsUrl || null, addressNote || null, req.user.id]
  );
  res.json({ ok: true });
});

// ---------- Google Maps link -> coordinates ----------

// Coordinates can appear in a Maps link in several ways. The place marker (!3d..!4d..)
// is the most precise, so it is tried first; "@lat,lng" is only where the map was
// centred.
const COORD_PATTERNS = [
  /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/,
  /[?&](?:q|query|ll|destination|daddr|center)=(?:loc:)?(-?\d+(?:\.\d+)?)(?:,|%2C)\s*(?:\+|%20)?(-?\d+(?:\.\d+)?)/i,
  /\/(?:place|search|dir)\/[^/]*?(-?\d{1,2}\.\d+)(?:,|%2C)\s*(?:\+|%20)?(-?\d{1,3}\.\d+)/i,
  /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
];

function coordsIn(text) {
  for (const re of COORD_PATTERNS) {
    const m = text.match(re);
    if (m) {
      const lat = Number(m[1]);
      const lng = Number(m[2]);
      if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) return { lat, lng };
    }
  }
  return null;
}

// Short links (maps.app.goo.gl/...) only redirect to the full link. Follow the
// redirects ourselves, and only to Google hosts, so this endpoint cannot be used to
// make our server call arbitrary addresses.
const GOOGLE_HOST = /^(?:[a-z0-9-]+\.)*(?:google\.[a-z.]+|goo\.gl|app\.goo\.gl)$/i;

function isGoogleUrl(u) {
  try {
    const url = new URL(u);
    return url.protocol === 'https:' && GOOGLE_HOST.test(url.hostname);
  } catch {
    return false;
  }
}

async function expandShortLink(start) {
  let url = start;
  for (let hop = 0; hop < 5; hop++) {
    const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(5000) });
    const next = res.headers.get('location');
    if (res.status < 300 || res.status >= 400 || !next) return url;
    url = new URL(next, url).toString();
    if (coordsIn(decodeURIComponent(url))) return url;
    if (!isGoogleUrl(url)) return url;
  }
  return url;
}

const linkSchema = z.object({ url: z.string().trim().min(1, 'Paste a Google Maps link').max(2000) });
const NO_COORDS = 'We could not find a location in that link. Open the place in Google Maps and share its link again.';

exports.parseMapsLink = asyncHandler(async (req, res) => {
  const { url } = parse(linkSchema, req.body);
  let found = coordsIn(decodeURIComponent(url));
  if (!found && isGoogleUrl(url)) {
    try {
      found = coordsIn(decodeURIComponent(await expandShortLink(url)));
    } catch {
      found = null; // network problem or timeout: same answer as an unreadable link
    }
  }
  if (!found) throw new ApiError(400, 'VALIDATION_ERROR', NO_COORDS);
  res.json(found);
});

// ---------- Captain documents ----------

const docsSchema = z.object({
  cnic: z.string().trim().min(4, 'CNIC is too short').max(30),
  licenceNo: z.string().trim().min(4, 'Licence number is too short').max(30),
  licenceExpiry: z.string().refine(isValidDate, 'Use a real date in the form YYYY-MM-DD'),
});

const last4 = (s) => (s ? s.slice(-4) : null);

exports.getCaptainDocuments = asyncHandler(async (req, res) => {
  const [[d]] = await pool.query('SELECT * FROM captain_documents WHERE captain_id = ?', [req.user.id]);
  if (!d) throw new ApiError(404, 'NOT_FOUND', 'No documents saved yet');
  res.json({
    cnicLast4: last4(decrypt(d.cnic_encrypted)),
    licenceNoLast4: last4(decrypt(d.licence_no_encrypted)),
    licenceExpiry: d.licence_expiry,
    verificationStatus: d.verification_status,
    rejectionReason: d.rejection_reason,
  });
});

// Saving always resets verification to pending: the head must check the new details.
exports.saveCaptainDocuments = asyncHandler(async (req, res) => {
  const { cnic, licenceNo, licenceExpiry } = parse(docsSchema, req.body);
  await pool.transaction(async (conn) => {
    await conn.query(
      `INSERT INTO captain_documents (captain_id, cnic_encrypted, licence_no_encrypted, licence_expiry, verification_status)
       VALUES (?, ?, ?, ?, 'pending')
       ON DUPLICATE KEY UPDATE cnic_encrypted = VALUES(cnic_encrypted),
         licence_no_encrypted = VALUES(licence_no_encrypted), licence_expiry = VALUES(licence_expiry),
         verification_status = 'pending', verified_by = NULL, verified_at = NULL, rejection_reason = NULL`,
      [req.user.id, encrypt(cnic), encrypt(licenceNo), licenceExpiry]
    );
    await audit(conn, req.user.id, 'captain_documents.saved', 'user', req.user.id);
  });
  res.json({ verificationStatus: 'pending' });
});
