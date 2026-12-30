import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createPublicKey, generateKeyPairSync } from 'crypto';
import request from 'supertest';
import { DataSource, Repository } from 'typeorm';
import {
  AccessTokenService,
  DEVELOPER_AUDIENCE,
} from '../src/keys/access-token.service';
import { SigningKey } from '../src/keys/signing-key.entity';
import {
  ACTIVATION_DELAY_MS,
  SigningKeysService,
} from '../src/keys/signing-keys.service';
import { createTestApp, TEST_ENV } from './utils/create-test-app';

describe('Public-key access tokens (e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let keys: SigningKeysService;
  let keysRepo: Repository<SigningKey>;
  let accessTokens: AccessTokenService;

  const jwt = new JwtService();
  const user = { email: 'dev@example.com', password: 'Valid-passw0rd' };
  const issuer = TEST_ENV.ISSUER_URL;

  const login = async () => {
    const res = await http.post('/auth/login').send(user).expect(201);
    return {
      token: res.body.access_token as string,
      cookie: [].concat(res.headers['set-cookie'])[0] as string,
    };
  };
  const kidOf = (token: string): string =>
    jwt.decode(token, { complete: true }).header.kid;
  const me = (token: string) =>
    http.get('/users/me').set('Authorization', `Bearer ${token}`);
  const jwks = async () =>
    (await http.get('/.well-known/jwks.json').expect(200)).body.keys;

  /** What a customer's backend does: it only has the JWKS URL. */
  async function verifyAsCustomer(token: string, audience: string) {
    const jwk = (await jwks()).find((k) => k.kid === kidOf(token));
    const publicKey = createPublicKey({ key: jwk, format: 'jwk' })
      .export({ type: 'spki', format: 'pem' })
      .toString();
    return jwt.verify(token, {
      publicKey,
      algorithms: ['RS256'],
      issuer,
      audience,
    });
  }

  beforeEach(async () => {
    app = await createTestApp();
    http = request(app.getHttpServer());
    keys = app.get(SigningKeysService);
    keysRepo = app.get(DataSource).getRepository(SigningKey);
    accessTokens = app.get(AccessTokenService);
    await http.post('/users/register').send(user).expect(201);
  });

  afterEach(async () => {
    await app.close();
  });

  describe('publishing keys', () => {
    it('publishes only the public half, and lets verifiers cache it', async () => {
      const res = await http.get('/.well-known/jwks.json').expect(200);
      expect(res.headers['cache-control']).toBe('public, max-age=300');
      expect(res.body).toEqual({
        keys: [
          {
            kty: 'RSA',
            n: expect.any(String),
            e: 'AQAB',
            kid: expect.any(String),
            use: 'sig',
            alg: 'RS256',
          },
        ],
      });
    });

    it('stores the private key encrypted', async () => {
      await login();
      const [key] = await keysRepo.find();
      const raw = Buffer.from(key.encryptedPrivateKey, 'base64').toString();
      expect(key.encryptedPrivateKey + raw).not.toContain('PRIVATE KEY');
    });

    it('creates one first key for simultaneous requests', async () => {
      await Promise.all([jwks(), jwks(), login()]);
      expect(await keysRepo.count()).toBe(1);
    });
  });

  describe('verifying as a customer', () => {
    it('needs only the published keys', async () => {
      const token = await accessTokens.sign({ sub: 'user-1' }, 'app_one');
      expect(await verifyAsCustomer(token, 'app_one')).toMatchObject({
        sub: 'user-1',
        iss: issuer,
        aud: 'app_one',
      });
    });

    it("rejects another app's token", async () => {
      const token = await accessTokens.sign({ sub: 'user-1' }, 'app_one');
      await expect(verifyAsCustomer(token, 'app_two')).rejects.toThrow(
        'audience invalid',
      );
    });
  });

  describe('tokens this API refuses', () => {
    const claims = { sub: '1', email: user.email, role: 'admin' };

    it('accepts its own token', async () => {
      await me((await login()).token).expect(200);
    });

    it("an app user's token, even with a developer's id", async () => {
      await me(await accessTokens.sign(claims, 'app_one')).expect(401);
    });

    it('wrong issuer, wrong audience, no audience and expired', async () => {
      const { kid, privateKey } = await keys.current();
      const sign = (options: object) =>
        jwt.sign(claims, {
          algorithm: 'RS256',
          privateKey,
          keyid: kid,
          expiresIn: 60,
          ...options,
        });
      const audience = DEVELOPER_AUDIENCE;
      // Proves the rejections below are caused by the one changed option
      await me(sign({ issuer, audience })).expect(200);

      await me(sign({ issuer: 'https://evil.example', audience })).expect(401);
      await me(sign({ issuer, audience: 'other' })).expect(401);
      await me(sign({ issuer })).expect(401);
      await me(sign({ issuer, audience, expiresIn: -1 })).expect(401);
    });

    it('a token signed by someone else', async () => {
      const { kid } = await keys.current();
      const privateKey = generateKeyPairSync('rsa', { modulusLength: 2048 })
        .privateKey.export({ type: 'pkcs8', format: 'pem' })
        .toString();
      const sign = (keyid?: string) =>
        jwt.sign(claims, {
          algorithm: 'RS256',
          privateKey,
          issuer,
          audience: DEVELOPER_AUDIENCE,
          ...(keyid && { keyid }),
        });
      await me(sign(kid)).expect(401); // claims to use our key
      await me(sign('unknown')).expect(401);
      await me(sign()).expect(401);
    });

    it('algorithm confusion: the public key used as an HMAC secret', async () => {
      const { kid } = await keys.current();
      const secret = await keys.publicKey(kid);
      const encode = (value: object) =>
        Buffer.from(JSON.stringify(value)).toString('base64url');
      const now = Math.floor(Date.now() / 1000);
      const body = `${encode({ alg: 'HS256', typ: 'JWT', kid })}.${encode({
        ...claims,
        iss: issuer,
        aud: DEVELOPER_AUDIENCE,
        iat: now,
        exp: now + 60,
      })}`;
      const { createHmac } = await import('crypto');
      const mac = createHmac('sha256', secret).update(body).digest('base64url');
      await me(`${body}.${mac}`).expect(401);
    });

    it('an unsigned token, and text that is not a token', async () => {
      const { kid } = await keys.current();
      const encode = (value: object) =>
        Buffer.from(JSON.stringify(value)).toString('base64url');
      const unsigned = `${encode({ alg: 'none', kid })}.${encode({
        ...claims,
        iss: issuer,
        aud: DEVELOPER_AUDIENCE,
        exp: 4_102_444_800,
      })}.`;
      await me(unsigned).expect(401);
      await me('not-a-token').expect(401);
      await me('a.b.c').expect(401);
    });
  });

  describe('rotation', () => {
    it('publishes the new key first, then signs with it, and logs nobody out', async () => {
      const before = await login();
      const oldKid = kidOf(before.token);

      const next = await keys.rotate();
      expect(next.activeFrom.getTime()).toBeGreaterThan(
        Date.now() + ACTIVATION_DELAY_MS - 5000,
      );
      expect((await jwks()).map((k) => k.kid)).toEqual([oldKid, next.kid]);
      expect(kidOf((await login()).token)).toBe(oldKid);

      // The waiting time has passed
      const past = new Date(Date.now() - 5000);
      await keysRepo.update({ kid: next.kid }, { activeFrom: past });
      await keysRepo.update(
        { kid: oldKid },
        { activeFrom: new Date(Date.now() - 60_000) },
      );
      await keys.reload();
      const after = await login();
      expect(kidOf(after.token)).toBe(next.kid);
      await me(after.token).expect(200);
      await me(before.token).expect(200);
      await verifyAsCustomer(before.token, DEVELOPER_AUDIENCE);
    });

    it('keeps the old key until every token it may still sign has expired', async () => {
      const { token } = await login();
      const next = await keys.rotate();
      const old = await keysRepo.findOneByOrFail({ kid: kidOf(token) });
      const lastTokenExpires = next.activeFrom.getTime() + 15 * 60_000;
      expect(old.expiresAt.getTime()).toBeGreaterThan(lastTokenExpires);
    });

    it('stops publishing and accepting an expired key, then deletes it', async () => {
      const { token } = await login();
      const oldKid = kidOf(token);
      const next = await keys.rotate();
      await keysRepo.update(
        { kid: oldKid },
        { expiresAt: new Date(Date.now() - 5000) },
      );
      await keys.reload();

      await me(token).expect(401);
      expect((await jwks()).map((k) => k.kid)).toEqual([next.kid]);
      await keys.deleteExpired();
      expect((await keysRepo.find()).map((k) => k.kid)).toEqual([next.kid]);
    });

    it('can sign straight away when rotated before the first use', async () => {
      await keys.rotate();
      await me((await login()).token).expect(200);
    });

    it('drops a leaked key at once; clients recover by refreshing', async () => {
      const { token, cookie } = await login();
      const next = await keys.rotate({ immediate: true });

      expect((await jwks()).map((k) => k.kid)).toEqual([next.kid]);
      await me(token).expect(401);
      const res = await http
        .post('/auth/refresh')
        .set('Cookie', cookie)
        .expect(201);
      expect(kidOf(res.body.access_token)).toBe(next.kid);
      await me(res.body.access_token).expect(200);
    });
  });
});
