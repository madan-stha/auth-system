import { decryptPrivateKey, encryptPrivateKey } from './key-encryption';

describe('private key encryption', () => {
  const secret = 's'.repeat(32);
  const encrypted = encryptPrivateKey('PRIVATE', 'kid-1', secret);

  it('decrypts what it encrypted, and never repeats a ciphertext', () => {
    expect(decryptPrivateKey(encrypted, 'kid-1', secret)).toBe('PRIVATE');
    expect(encryptPrivateKey('PRIVATE', 'kid-1', secret)).not.toBe(encrypted);
  });

  it('fails with another secret', () => {
    expect(() =>
      decryptPrivateKey(encrypted, 'kid-1', 'x'.repeat(32)),
    ).toThrow();
  });

  it('fails when the key was moved to another key id', () => {
    expect(() => decryptPrivateKey(encrypted, 'kid-2', secret)).toThrow();
  });

  it('fails when the data was changed', () => {
    const raw = Buffer.from(encrypted, 'base64');
    raw[raw.length - 1] ^= 1;
    expect(() =>
      decryptPrivateKey(raw.toString('base64'), 'kid-1', secret),
    ).toThrow();
  });
});
