const crypto = require('crypto');

// CNIC and licence numbers are stored encrypted (AES-256-GCM), so a leaked database
// dump does not expose them. ENCRYPTION_KEY is 64 hex characters (32 bytes), e.g.
//   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
// Stored format: "v1:<iv hex>:<auth tag hex>:<ciphertext hex>"

function key() {
  const hex = process.env.ENCRYPTION_KEY || '';
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) {
    throw new Error('ENCRYPTION_KEY must be 64 hex characters');
  }
  return Buffer.from(hex, 'hex');
}

function encrypt(plain) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  return ['v1', iv.toString('hex'), cipher.getAuthTag().toString('hex'), data.toString('hex')].join(':');
}

function decrypt(stored) {
  if (!stored || !stored.startsWith('v1:')) {
    // The development seed writes fake values without encryption. Return them as they are.
    return stored;
  }
  const [, iv, tag, data] = stored.split(':');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'hex'));
  decipher.setAuthTag(Buffer.from(tag, 'hex'));
  return Buffer.concat([decipher.update(Buffer.from(data, 'hex')), decipher.final()]).toString('utf8');
}

module.exports = { encrypt, decrypt };
