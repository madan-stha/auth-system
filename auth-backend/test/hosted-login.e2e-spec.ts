import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, createPublicKey, randomBytes } from 'crypto';
import request from 'supertest';
import { DataSource, Repository } from 'typeorm';
import { AppUser } from '../src/app-users/app-user.entity';
import { AppSession } from '../src/oauth/app-session.entity';
import { AppSessionsService } from '../src/oauth/app-sessions.service';
import { AuthorizationCode } from '../src/oauth/authorization-code.entity';
import { AuthorizationCodesService } from '../src/oauth/authorization-codes.service';
import { createTestApp, TEST_ENV } from './utils/create-test-app';

const CALLBACK = 'https://shop.example/callback?source=login';
const PASSWORD = 'Valid-passw0rd';

interface Client {
  clientId: string;
  clientSecret: string;
}

describe('Hosted login (e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let codesRepo: Repository<AuthorizationCode>;
  let developer: string;
  let shop: Client;
  let other: Client;

  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');

  async function createClient(name: string): Promise<Client> {
    const res = await http
      .post('/applications')
      .set('Authorization', developer)
      .send({ name, redirectUrls: [CALLBACK, 'http://localhost:4000/cb'] })
      .expect(201);
    return res.body;
  }

  const authorizeQuery = (changes: Record<string, unknown> = {}) => {
    const query = {
      response_type: 'code',
      client_id: shop.clientId,
      redirect_uri: CALLBACK,
      state: 'state-1',
      code_challenge: challenge,
      code_challenge_method: 'S256',
      ...changes,
    };
    return Object.fromEntries(
      Object.entries(query).filter(([, value]) => value !== undefined),
    );
  };

  const openPage = (changes = {}) =>
    http.get('/oauth/authorize').query(authorizeQuery(changes));

  /** Opens the page and submits its form, as a browser does. */
  async function submit(
    fields: Record<string, string>,
    changes: Record<string, unknown> = {},
  ) {
    const page = await openPage(changes).expect(200);
    const cookie = [].concat(page.headers['set-cookie'])[0].split(';')[0];
    const csrf = /name="csrf" value="([^"]+)"/.exec(page.text)[1];
    const action = /action="([^"]+)"/.exec(page.text)[1];
    return http
      .post(`/oauth/authorize${action.replace(/&amp;/g, '&')}`)
      .set('Cookie', cookie)
      .type('form')
      .send({ csrf, ...fields });
  }

  const signUp = (email: string, changes = {}, password = PASSWORD) =>
    submit({ email, password }, { prompt: 'create', ...changes });

  const paramsOf = (res: request.Response) =>
    new URL(res.headers.location).searchParams;

  let counter = 0;
  const newEmail = () => `customer${++counter}@example.com`;
  const newCode = async (changes = {}) => {
    const res = await signUp(newEmail(), changes);
    expect(res.status).toBe(303);
    return paramsOf(res).get('code');
  };

  const exchange = (
    code: string,
    changes: Record<string, unknown> = {},
    client = shop,
  ) =>
    http
      .post('/oauth/token')
      .auth(client.clientId, client.clientSecret)
      .type('form')
      .send({
        grant_type: 'authorization_code',
        code,
        redirect_uri: CALLBACK,
        code_verifier: verifier,
        ...changes,
      });

  const expectInvalidGrant = (res: request.Response) => {
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: 'invalid_grant',
      error_description: 'The code is invalid, expired or already used',
    });
  };

  beforeAll(async () => {
    app = await createTestApp();
    http = request(app.getHttpServer());
    codesRepo = app.get(DataSource).getRepository(AuthorizationCode);
    const dev = { email: 'dev@example.com', password: PASSWORD };
    await http.post('/users/register').send(dev).expect(201);
    const res = await http.post('/auth/login').send(dev).expect(201);
    developer = `Bearer ${res.body.access_token}`;
    shop = await createClient('Tom & <b>Jerry</b>');
    other = await createClient('Other');
  });

  afterAll(async () => {
    await app.close();
  });

  it('logs a new and a returning user in to an app', async () => {
    const email = newEmail();
    const signedUp = await signUp(`  ${email.toUpperCase()} `);
    expect(signedUp.status).toBe(303);
    expect(signedUp.headers.location.startsWith(`${CALLBACK}&code=`)).toBe(
      true,
    );
    expect(paramsOf(signedUp).get('state')).toBe('state-1');
    expect(paramsOf(signedUp).get('iss')).toBe(TEST_ENV.ISSUER_URL);

    const first = await exchange(paramsOf(signedUp).get('code'));
    expect(first.status).toBe(200);
    expect(first.headers['cache-control']).toBe('no-store');
    expect(first.body).toEqual({
      access_token: expect.any(String),
      token_type: 'Bearer',
      expires_in: 900,
      refresh_token: expect.any(String),
    });

    const loggedIn = await submit({ email, password: PASSWORD });
    const second = await exchange(paramsOf(loggedIn).get('code'));

    // The app's backend verifies the token with the published key
    const jwt = new JwtService();
    const { keys } = (await http.get('/.well-known/jwks.json')).body;
    const verify = (token: string) =>
      jwt.verify(token, {
        publicKey: createPublicKey({ key: keys[0], format: 'jwk' })
          .export({ type: 'spki', format: 'pem' })
          .toString(),
        algorithms: ['RS256'],
        issuer: TEST_ENV.ISSUER_URL,
        audience: shop.clientId,
      });
    const user = await app
      .get(DataSource)
      .getRepository(AppUser)
      .findOneByOrFail({ email });
    expect(verify(first.body.access_token).sub).toBe(user.publicId);
    expect(verify(second.body.access_token).sub).toBe(user.publicId);

    // It is not a developer token
    await http
      .get('/applications')
      .set('Authorization', `Bearer ${first.body.access_token}`)
      .expect(401);
  });

  describe('the page', () => {
    it('shows the app name as text and can not be framed or scripted', async () => {
      const res = await openPage().expect(200);
      expect(res.text).toContain('Tom &amp; &lt;b&gt;Jerry&lt;/b&gt;');
      expect(res.text).not.toContain('<b>Jerry');
      expect(res.headers['content-type']).toMatch(/^text\/html/);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.headers['content-security-policy']).toMatch(
        /default-src 'none'.*frame-ancestors 'none'/,
      );
    });

    it('escapes everything the request or the user supplies', async () => {
      const attack = '"><script>alert(1)</script>';
      expect((await openPage({ state: attack })).text).not.toContain('<script');
      const res = await submit(
        { email: attack, name: attack, password: 'x' },
        { prompt: 'create' },
      );
      expect(res.status).toBe(400);
      expect(res.text).not.toContain('<script');
      expect(res.text).toContain('&quot;&gt;&lt;script&gt;');
    });

    it('returns state exactly as it was sent', async () => {
      const state = 'a b&c=d+é"#';
      const res = await signUp(newEmail(), { state });
      expect(paramsOf(res).get('state')).toBe(state);
    });
  });

  describe('a bad login request', () => {
    it.each([
      ['no client', { client_id: undefined }],
      ['an unknown client', { client_id: 'app_nope' }],
      ['no redirect URL', { redirect_uri: undefined }],
      ['another site', { redirect_uri: 'https://evil.example/callback' }],
      ['a longer path', { redirect_uri: `${CALLBACK}/x` }],
      ['a shorter URL', { redirect_uri: 'https://shop.example/callback' }],
      [
        'two redirect URLs',
        { redirect_uri: [CALLBACK, 'https://evil.example'] },
      ],
    ])('never redirects for %s', async (_case, changes) => {
      for (const res of [
        await openPage(changes),
        await http.post('/oauth/authorize').query(authorizeQuery(changes)),
      ]) {
        expect(res.status).toBe(400);
        expect(res.headers.location).toBeUndefined();
        expect(res.text).toContain('Can&#39;t log in');
      }
    });

    it.each([
      ['unsupported_response_type', { response_type: 'token' }],
      ['invalid_request', { code_challenge: undefined }],
      ['invalid_request', { code_challenge: 'short' }],
      ['invalid_request', { code_challenge_method: 'plain' }],
      ['invalid_request', { code_challenge_method: undefined }],
      ['login_required', { prompt: 'none' }],
    ])('reports %s to the app for %j', async (error, changes) => {
      const res = await openPage(changes).expect(303);
      expect(res.headers.location.startsWith(`${CALLBACK}&error=`)).toBe(true);
      expect(paramsOf(res).get('error')).toBe(error);
      expect(paramsOf(res).get('state')).toBe('state-1');
      expect(paramsOf(res).has('code')).toBe(false);
    });
  });

  describe('logging in', () => {
    it('answers the same for a wrong password and an unknown email', async () => {
      const email = newEmail();
      await signUp(email);
      const wrong = await submit({ email, password: 'Wrong-passw0rd' });
      const unknown = await submit({ email: newEmail(), password: PASSWORD });
      for (const res of [wrong, unknown]) {
        expect(res.status).toBe(401);
        expect(res.text).toContain('Wrong email or password.');
        expect(res.text).not.toContain(PASSWORD);
        expect(res.headers.location).toBeUndefined();
      }
    });

    it("does not accept another app's user or a developer", async () => {
      const email = newEmail();
      await signUp(email, { client_id: other.clientId });
      expect((await submit({ email, password: PASSWORD })).status).toBe(401);
      const dev = { email: 'dev@example.com', password: PASSWORD };
      expect((await submit(dev)).status).toBe(401);
    });

    it('explains a weak password and an email that is taken', async () => {
      const weak = await signUp(newEmail(), {}, 'weak');
      expect(weak.status).toBe(400);
      expect(weak.text).toMatch(/role="alert">Password must/);

      const email = newEmail();
      await signUp(email);
      const taken = await signUp(email);
      expect(taken.status).toBe(409);
      expect(taken.text).toContain('already exists');
    });

    it.each([
      ['no cookie', undefined, 'x'.repeat(43)],
      ['another value', `login_csrf=${'y'.repeat(43)}`, 'x'.repeat(43)],
      ['no form value', `login_csrf=${'y'.repeat(43)}`, undefined],
    ])('refuses a form sent by another site: %s', async (_c, cookie, csrf) => {
      const email = newEmail();
      await signUp(email);
      const post = http
        .post('/oauth/authorize')
        .query(authorizeQuery())
        .type('form');
      if (cookie) post.set('Cookie', cookie);
      const res = await post.send({
        email,
        password: PASSWORD,
        ...(csrf && { csrf }),
      });
      expect(res.status).toBe(403);
      expect(res.headers.location).toBeUndefined();
    });
  });

  describe('exchanging the code', () => {
    it('stores only a hash of the code', async () => {
      const code = await newCode();
      const codeHash = createHash('sha256').update(code).digest('hex');
      expect(await codesRepo.countBy({ codeHash })).toBe(1);
    });

    it('works once', async () => {
      const code = await newCode();
      expect((await exchange(code)).status).toBe(200);
      expectInvalidGrant(await exchange(code));
    });

    it('works once for simultaneous requests', async () => {
      const code = await newCode();
      const results = await Promise.all([exchange(code), exchange(code)]);
      expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
    });

    it('refuses an expired code', async () => {
      const code = await newCode();
      const codeHash = createHash('sha256').update(code).digest('hex');
      await codesRepo.update(
        { codeHash },
        { expiresAt: new Date(Date.now() - 2000) },
      );
      expectInvalidGrant(await exchange(code));

      await app.get(AuthorizationCodesService).deleteExpired();
      expect(await codesRepo.countBy({ codeHash })).toBe(0);
    });

    it('refuses the wrong PKCE verifier, and then the code is used up', async () => {
      const code = await newCode();
      expectInvalidGrant(
        await exchange(code, { code_verifier: 'z'.repeat(43) }),
      );
      expectInvalidGrant(await exchange(code));
    });

    it('refuses a different redirect URL, even a registered one', async () => {
      const code = await newCode();
      expectInvalidGrant(
        await exchange(code, { redirect_uri: 'http://localhost:4000/cb' }),
      );
    });

    it('refuses another app without using up the code', async () => {
      const code = await newCode();
      expectInvalidGrant(await exchange(code, {}, other));
      expect((await exchange(code)).status).toBe(200);
    });

    it.each([
      ['invalid_request', { grant_type: undefined }],
      ['unsupported_grant_type', { grant_type: 'password' }],
      ['invalid_request', { grant_type: 'refresh_token' }],
      ['invalid_request', { code: undefined }],
      ['invalid_request', { redirect_uri: undefined }],
      ['invalid_request', { code_verifier: undefined }],
      ['invalid_request', { code_verifier: 'short' }],
      ['invalid_request', { code: ['a', 'b'] }],
    ])('answers %s for %j', async (error, changes) => {
      const res = await exchange('some-code', changes);
      expect(res.status).toBe(400);
      expect(res.body.error).toBe(error);
    });
  });

  describe('staying logged in', () => {
    const LONG_AGO = new Date(Date.now() - 60_000);
    let sessionsRepo: Repository<AppSession>;

    beforeAll(() => {
      sessionsRepo = app.get(DataSource).getRepository(AppSession);
    });

    interface Tokens {
      access_token: string;
      refresh_token: string;
    }
    const startSession = async (): Promise<Tokens> =>
      (await exchange(await newCode())).body;
    const sidOf = (tokens: Tokens): string =>
      new JwtService().decode(tokens.access_token).sid;
    const refresh = (token: string, client = shop) =>
      http
        .post('/oauth/token')
        .auth(client.clientId, client.clientSecret)
        .type('form')
        .send({ grant_type: 'refresh_token', refresh_token: token });
    const revoke = (token: string | undefined, client = shop) =>
      http
        .post('/oauth/revoke')
        .auth(client.clientId, client.clientSecret)
        .type('form')
        .send({ token });
    const expectRefused = (res: request.Response) => {
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('invalid_grant');
    };
    /** Moves the last refresh out of the grace period. */
    const passGracePeriod = (tokens: Tokens) =>
      sessionsRepo.update(
        { publicId: sidOf(tokens) },
        { lastActiveAt: LONG_AGO },
      );

    it('gets new tokens for the same user and session, again and again', async () => {
      const first = await startSession();
      const second = await refresh(first.refresh_token);
      expect(second.status).toBe(200);
      expect(second.headers['cache-control']).toBe('no-store');
      expect(second.body.refresh_token).not.toBe(first.refresh_token);
      const third = await refresh(second.body.refresh_token);
      expect(third.status).toBe(200);

      const claims = (t: Tokens) => {
        const { sub, sid, aud } = new JwtService().decode(t.access_token);
        return { sub, sid, aud };
      };
      expect(claims(third.body)).toEqual(claims(first));
      expect(claims(first).aud).toBe(shop.clientId);
    });

    it('stores only a hash, and extends the session on refresh', async () => {
      const tokens = await startSession();
      const publicId = sidOf(tokens);
      const soon = new Date(Date.now() + 60_000);
      await sessionsRepo.update({ publicId }, { expiresAt: soon });
      await refresh(tokens.refresh_token).expect(200);

      const session = await sessionsRepo.findOneByOrFail({ publicId });
      expect(JSON.stringify(session)).not.toContain(
        tokens.refresh_token.split('.')[1],
      );
      expect(session.expiresAt.getTime()).toBeGreaterThan(
        Date.now() + 6 * 24 * 60 * 60 * 1000,
      );
    });

    it("records the user's browser, not the app's server", async () => {
      const page = await openPage().set('User-Agent', 'Phone');
      const cookie = [].concat(page.headers['set-cookie'])[0].split(';')[0];
      const csrf = /name="csrf" value="([^"]+)"/.exec(page.text)[1];
      const res = await http
        .post('/oauth/authorize')
        .query(authorizeQuery({ prompt: 'create' }))
        .set('Cookie', cookie)
        .set('User-Agent', 'Phone')
        .type('form')
        .send({ csrf, email: newEmail(), password: PASSWORD });
      const tokens = await exchange(paramsOf(res).get('code'));
      const session = await sessionsRepo.findOneByOrFail({
        publicId: sidOf(tokens.body),
      });
      expect(session.userAgent).toBe('Phone');
      expect(session.ip).toEqual(expect.any(String));
    });

    it('ends the session when a used token comes back', async () => {
      const stolen = await startSession();
      const current = (await refresh(stolen.refresh_token)).body;
      await passGracePeriod(stolen);
      expectRefused(await refresh(stolen.refresh_token));
      expectRefused(await refresh(current.refresh_token));
    });

    it('only refuses a used token right after the refresh', async () => {
      const first = await startSession();
      const current = (await refresh(first.refresh_token)).body;
      expectRefused(await refresh(first.refresh_token));
      expect((await refresh(current.refresh_token)).status).toBe(200);
    });

    it('lets only one of two simultaneous refreshes through', async () => {
      const { refresh_token } = await startSession();
      const results = await Promise.all([
        refresh(refresh_token),
        refresh(refresh_token),
      ]);
      expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
    });

    it("refuses another app, without harming the user's session", async () => {
      const tokens = await startSession();
      await passGracePeriod(tokens);
      expectRefused(await refresh(tokens.refresh_token, other));
      await revoke(tokens.refresh_token, other).expect(200);
      expect((await refresh(tokens.refresh_token)).status).toBe(200);
    });

    it('refuses an expired session, then deletes it', async () => {
      const tokens = await startSession();
      const publicId = sidOf(tokens);
      await sessionsRepo.update({ publicId }, { expiresAt: LONG_AGO });
      expectRefused(await refresh(tokens.refresh_token));
      await app.get(AppSessionsService).deleteExpired();
      expect(await sessionsRepo.countBy({ publicId })).toBe(0);
    });

    it.each(['nonsense', `${'0'.repeat(32)}.${'x'.repeat(43)}`])(
      'refuses the made-up token %s',
      async (token) => {
        expectRefused(await refresh(token));
        await revoke(token).expect(200);
      },
    );

    it('logs out one session and leaves the others', async () => {
      const email = newEmail();
      const phone = await exchange(paramsOf(await signUp(email)).get('code'));
      const login = await submit({ email, password: PASSWORD });
      const laptop = await exchange(paramsOf(login).get('code'));

      await revoke(phone.body.refresh_token).expect(200);
      expectRefused(await refresh(phone.body.refresh_token));
      expect((await refresh(laptop.body.refresh_token)).status).toBe(200);
    });

    it('needs the app credentials and a token to log out', async () => {
      const wrong = await revoke('x', { ...shop, clientSecret: 'wrong' });
      expect(wrong.status).toBe(401);
      const missing = await revoke(undefined);
      expect(missing.body.error).toBe('invalid_request');
    });

    it('ends the session when its login code is replayed', async () => {
      const code = await newCode();
      const tokens = (await exchange(code)).body;
      expectInvalidGrant(await exchange(code));
      expectRefused(await refresh(tokens.refresh_token));
    });

    it('ends the sessions of a deleted user', async () => {
      const tokens = await startSession();
      const { sub } = new JwtService().decode(tokens.access_token);
      await http
        .delete(`/applications/${shop.clientId}/users/${sub}`)
        .set('Authorization', developer)
        .expect(204);
      expectRefused(await refresh(tokens.refresh_token));
    });
  });

  describe('identifying the app', () => {
    const post = (body: object) =>
      http.post('/oauth/token').type('form').send(body);

    it('accepts the credentials in the body', async () => {
      const res = await post({
        grant_type: 'authorization_code',
        code: await newCode(),
        redirect_uri: CALLBACK,
        code_verifier: verifier,
        client_id: shop.clientId,
        client_secret: shop.clientSecret,
      });
      expect(res.status).toBe(200);
    });

    it('refuses a wrong, missing or foreign secret without using up the code', async () => {
      const code = await newCode();
      const attempts = [
        { ...shop, clientSecret: 'wrong' },
        { ...shop, clientSecret: other.clientSecret },
        { ...shop, clientId: 'app_nope' },
      ];
      for (const client of attempts) {
        const res = await exchange(code, {}, client);
        expect(res.status).toBe(401);
        expect(res.body.error).toBe('invalid_client');
        expect(res.headers['www-authenticate']).toMatch(/^Basic/);
      }
      const noSecret = await post({ client_id: shop.clientId, code });
      expect(noSecret.status).toBe(401);
      const garbage = await http
        .post('/oauth/token')
        .set('Authorization', 'Basic %%%')
        .type('form')
        .send({ code });
      expect(garbage.status).toBe(401);
      expect((await exchange(code)).status).toBe(200);
    });

    it('stops accepting a rotated secret', async () => {
      const client = await createClient('Rotating');
      await http
        .post(`/applications/${client.clientId}/rotate-secret`)
        .set('Authorization', developer)
        .expect(201);
      expect((await exchange('x', {}, client)).status).toBe(401);
    });

    it('refuses credentials sent twice, and a JSON body', async () => {
      const twice = await exchange('x', { client_secret: shop.clientSecret });
      expect(twice.body.error).toBe('invalid_request');
      const json = await http
        .post('/oauth/token')
        .auth(shop.clientId, shop.clientSecret)
        .send({ grant_type: 'authorization_code' });
      expect(json.status).toBe(400);
      expect(json.body.error).toBe('invalid_request');
    });
  });
});

describe('Hosted login rate limit (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp({ AUTH_RATE_LIMIT_MAX: '2' });
  });

  afterAll(async () => {
    await app.close();
  });

  it('shows a readable page after too many attempts', async () => {
    const http = request(app.getHttpServer());
    await http.post('/oauth/authorize').expect(400);
    await http.post('/oauth/authorize').expect(400);
    const res = await http.post('/oauth/authorize').expect(429);
    expect(res.headers['content-type']).toMatch(/^text\/html/);
    expect(res.text).toContain('Too many attempts');
  });
});
