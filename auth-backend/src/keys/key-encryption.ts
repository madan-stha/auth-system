import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
} from 'crypto';

const IV_BYTES = 12;
const TAG_BYTES = 16;

const deriveKey = (secret: string) =>
  Buffer.from(hkdfSync('sha256', secret, '', 'auth-system signing keys', 32));

/**
 * Encrypts a private key with AES-256-GCM. The key id is authenticated too,
 * so an encrypted key can't be moved to another row unnoticed.
 */
export function encryptPrivateKey(
  pem: string,
  kid: string,
  secret: string,
): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', deriveKey(secret), iv);
  cipher.setAAD(Buffer.from(kid));
  const data = Buffer.concat([cipher.update(pem, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
}

/** Throws if the secret or key id is wrong, or the data was changed. */
export function decryptPrivateKey(
  encrypted: string,
  kid: string,
  secret: string,
): string {
  const raw = Buffer.from(encrypted, 'base64');
  const decipher = createDecipheriv(
    'aes-256-gcm',
    deriveKey(secret),
    raw.subarray(0, IV_BYTES),
    { authTagLength: TAG_BYTES },
  );
  decipher.setAAD(Buffer.from(kid));
  decipher.setAuthTag(raw.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
  return Buffer.concat([
    decipher.update(raw.subarray(IV_BYTES + TAG_BYTES)),
    decipher.final(),
  ]).toString('utf8');
}
