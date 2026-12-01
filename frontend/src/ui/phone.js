/*
  Phone numbers. People type them in many ways ("0300 1234567", "+92 300-1234567",
  "923001234567"); the API always uses "+923001234567".
  Returns the API form, or null if it is not a Pakistani mobile number.
*/
export function normalisePhone(raw) {
  let n = raw.replace(/[^\d+]/g, "");
  if (n.startsWith("+92")) n = n.slice(3);
  else if (n.startsWith("92")) n = n.slice(2);
  else if (n.startsWith("0")) n = n.slice(1);
  return /^3\d{9}$/.test(n) ? `+92${n}` : null;
}

/** "+923001234567" -> "0300 1234567", for showing to people */
export const displayPhone = (p) => (p && p.startsWith("+92") ? `0${p.slice(3, 6)} ${p.slice(6)}` : p);
