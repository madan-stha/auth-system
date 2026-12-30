import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createServer } from 'http';
import { AddressInfo } from 'net';
import * as oidc from 'openid-client';
import {
  AccessTokenService,
  DEVELOPER_AUDIENCE,
} from '../src/keys/access-token.service';
import { SigningKeysService } from '../src/keys/signing-keys.service';
import { createTestApp } from './utils/create-test-app';

const CALLBACK = 'http://localhost:4000/callback';
const AFTER_LOGOUT = 'http://localhost:4000/bye?from=login';
const SITE = 'http://localhost:4000';
const PASSWORD = 'Valid-passw0rd';

/** The issuer must contain the real port, so it is chosen in advance. */
async function freePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const { port } = server.address() as AddressInfo;
  await new Promise((done) => server.close(done));
  return port;
}

/**
 * The app in these tests is written with openid-client, a certified OpenID
 * Connect library, and knows only the issuer URL and its own credentials.
 */
describe('OpenID Connect with a standard library (e2e)', () => {
  let app: INestApplication;
  let issuer: string;
  let clientId: string;
  let shop: oidc.Configuration;
  let browserApp: oidc.Configuration;
  let browserAppId: string;
  const jwt = new JwtService();

  const post = async (path: string, body: object, token?: string) => {
    const res = await fetch(issuer + path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: JSON.stringify(body),
    });
    expect(res.status).toBe(201);
    return res.json();
  };

  /** What the user does in the browser: open the page, sign up, go back. */
  async function signUpInBrowser(url: URL, email: string): Promise<URL> {
    const page = await fetch(url);
    expect(page.status).toBe(200);
    const html = await page.text();
    const action = /action="([^"]+)"/.exec(html)[1].replace(/&amp;/g, '&');
    const back = await fetch(new URL(action, url), {
      method: 'POST',
      redirect: 'manual',
      headers: { Cookie: page.headers.getSetCookie()[0].split(';')[0] },
      body: new URLSearchParams({
        csrf: /name="csrf" value="([^"]+)"/.exec(html)[1],
        name: 'Sam',
        email,
        password: PASSWORD,
      }),
    });
    expect(back.status).toBe(303);
    return new URL(back.headers.get('location'));
  }

  let counter = 0;
  async function logIn(scope?: string, client = shop) {
    const email = `customer${++counter}@example.com`;
    const verifier = oidc.randomPKCECodeVerifier();
    const state = oidc.randomState();
    const nonce = oidc.randomNonce();
    const url = oidc.buildAuthorizationUrl(client, {
      redirect_uri: CALLBACK,
      code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
      code_challenge_method: 'S256',
      prompt: 'create',
      state,
      ...(scope && { scope, nonce }),
    });
    const callback = await signUpInBrowser(url, email);
    const tokens = await oidc.authorizationCodeGrant(client, callback, {
      pkceCodeVerifier: verifier,
      expectedState: state,
      ...(scope?.includes('openid') && {
        expectedNonce: nonce,
        idTokenExpected: true,
      }),
    });
    return { email, tokens };
  }

  const userInfo = (token: string, method = 'GET') =>
    fetch(`${issuer}/oauth/userinfo`, {
      method,
      headers: { Authorization: `Bearer ${token}` },
    });

  beforeAll(async () => {
    const port = await freePort();
    issuer = `http://localhost:${port}`;
    app = await createTestApp({ ISSUER_URL: issuer });
    await app.listen(port);

    const developer = { email: 'dev@example.com', password: PASSWORD };
    await post('/users/register', developer);
    const { access_token } = await post('/auth/login', developer);
    const created = await post(
      '/applications',
      {
        name: 'Shop',
        redirectUrls: [CALLBACK],
        postLogoutRedirectUrls: [AFTER_LOGOUT],
      },
      access_token,
    );
    clientId = created.clientId;
    shop = await oidc.discovery(
      new URL(issuer),
      clientId,
      created.clientSecret,
      undefined,
      // Tests have no HTTPS. Also check signatures, not only the connection.
      {
        execute: [oidc.allowInsecureRequests, oidc.enableNonRepudiationChecks],
      },
    );

    const publicApp = await post(
      '/applications',
      {
        name: 'Browser app',
        type: 'public',
        redirectUrls: [CALLBACK],
        allowedOrigins: [SITE],
      },
      access_token,
    );
    browserAppId = publicApp.clientId;
    browserApp = await oidc.discovery(
      new URL(issuer),
      browserAppId,
      undefined,
      oidc.None(),
      { execute: [oidc.allowInsecureRequests] },
    );
  });

  afterAll(async () => {
    await app.close();
  });

  it('logs in, reads the user, refreshes and logs out', async () => {
    const { email, tokens } = await logIn('openid email profile');
    const claims = tokens.claims();
    expect(claims).toMatchObject({
      iss: issuer,
      aud: clientId,
      email,
      email_verified: false,
      name: 'Sam',
      nonce: expect.any(String),
      auth_time: expect.any(Number),
    });
    expect(tokens.scope).toBe('openid email profile');

    // The library checks that the subject is the one from the ID token
    expect(
      await oidc.fetchUserInfo(shop, tokens.access_token, claims.sub),
    ).toEqual({ sub: claims.sub, email, email_verified: false, name: 'Sam' });

    const refreshed = await oidc.refreshTokenGrant(shop, tokens.refresh_token);
    expect(refreshed.claims()).toMatchObject({
      sub: claims.sub,
      auth_time: claims.auth_time,
    });

    await oidc.tokenRevocation(shop, refreshed.refresh_token);
    expect((await userInfo(refreshed.access_token)).status).toBe(401);
    await expect(
      oidc.refreshTokenGrant(shop, refreshed.refresh_token),
    ).rejects.toMatchObject({ error: 'invalid_grant' });
  });

  it('shares only what was asked for', async () => {
    const { tokens } = await logIn('openid');
    const { sub } = tokens.claims();
    expect(tokens.claims()).not.toHaveProperty('email');
    expect(tokens.claims()).not.toHaveProperty('name');
    expect(await (await userInfo(tokens.access_token)).json()).toEqual({ sub });
  });

  it('ignores scopes it does not know and says what it granted', async () => {
    const { tokens } = await logIn('openid admin email');
    expect(tokens.scope).toBe('openid email');
    expect(jwt.decode(tokens.access_token).scope).toBe('openid email');
  });

  it('still works as plain OAuth, without user details', async () => {
    const { tokens } = await logIn();
    expect(tokens.id_token).toBeUndefined();
    const res = await userInfo(tokens.access_token);
    expect(res.status).toBe(403);
    expect(res.headers.get('www-authenticate')).toContain('insufficient_scope');
  });

  it('answers userinfo by POST too', async () => {
    const { tokens } = await logIn('openid');
    expect((await userInfo(tokens.access_token, 'POST')).status).toBe(200);
  });

  it('refuses tokens that are not an access token of an app user', async () => {
    const { tokens } = await logIn('openid email');
    const { sub, sid } = tokens.claims();
    const signer = app.get(AccessTokenService);
    const forged = {
      'an ID token': tokens.id_token,
      'a developer token': await signer.sign({ sub, sid }, DEVELOPER_AUDIENCE),
      'an app claim that differs from the audience': await signer.sign(
        { sub, sid, client_id: clientId },
        'app_other',
      ),
      "another app's token for this session": await signer.sign(
        { sub, sid, client_id: 'app_other' },
        'app_other',
      ),
      'a changed token': tokens.access_token.slice(0, -6) + 'AAAAAA',
      nonsense: 'a.b.c',
    };
    for (const [name, token] of Object.entries(forged)) {
      const res = await userInfo(token);
      expect([name, res.status]).toEqual([name, 401]);
      expect(res.headers.get('www-authenticate')).toContain('invalid_token');
    }
    expect((await fetch(`${issuer}/oauth/userinfo`)).status).toBe(401);
  });

  it('refuses a nonce that is too long to store', async () => {
    const url = oidc.buildAuthorizationUrl(shop, {
      redirect_uri: CALLBACK,
      code_challenge: 'x'.repeat(43),
      code_challenge_method: 'S256',
      scope: 'openid',
      nonce: 'n'.repeat(513),
    });
    const res = await fetch(url, { redirect: 'manual' });
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toContain('error=invalid_request');
  });

  describe('an app without a backend', () => {
    const tokenRequest = (body: Record<string, string>, origin?: string) =>
      fetch(`${issuer}/oauth/token`, {
        method: 'POST',
        headers: { ...(origin && { Origin: origin }) },
        body: new URLSearchParams(body),
      });
    const refreshBody = (refreshToken: string, id: string) => ({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      client_id: id,
    });

    it('logs in, refreshes and logs out without a secret', async () => {
      const { tokens } = await logIn('openid', browserApp);
      const refreshed = await oidc.refreshTokenGrant(
        browserApp,
        tokens.refresh_token,
      );
      await oidc.tokenRevocation(browserApp, refreshed.refresh_token);
      expect((await userInfo(refreshed.access_token)).status).toBe(401);
    });

    it('still needs the PKCE secret', async () => {
      const url = oidc.buildAuthorizationUrl(browserApp, {
        redirect_uri: CALLBACK,
        code_challenge: 'x'.repeat(43),
        code_challenge_method: 'S256',
        prompt: 'create',
      });
      const back = await signUpInBrowser(url, 'pkce@example.com');
      const res = await tokenRequest({
        grant_type: 'authorization_code',
        client_id: browserAppId,
        code: back.searchParams.get('code'),
        redirect_uri: CALLBACK,
        code_verifier: 'v'.repeat(43),
      });
      expect(res.status).toBe(400);
      expect((await res.json()).error).toBe('invalid_grant');
    });

    it('does not let an app that has a secret leave it out', async () => {
      const { tokens } = await logIn('openid');
      const res = await tokenRequest(
        refreshBody(tokens.refresh_token, clientId),
      );
      expect(res.status).toBe(401);
      expect((await res.json()).error).toBe('invalid_client');
    });

    it('refuses a made-up secret', async () => {
      const res = await tokenRequest({
        ...refreshBody('x', browserAppId),
        client_secret: 'guess',
      });
      expect(res.status).toBe(401);
    });

    it("accepts scripts only from the app's own websites", async () => {
      const { tokens } = await logIn('openid', browserApp);
      const refresh = (origin: string) =>
        tokenRequest(refreshBody(tokens.refresh_token, browserAppId), origin);

      for (const origin of ['https://evil.example', 'null', `${SITE}.evil`]) {
        expect((await refresh(origin)).status).toBe(400);
        const info = await fetch(`${issuer}/oauth/userinfo`, {
          headers: {
            Origin: origin,
            Authorization: `Bearer ${tokens.access_token}`,
          },
        });
        expect(info.status).toBe(400);
      }
      // The refused attempts didn't use the token up
      const ok = await refresh(SITE);
      expect(ok.status).toBe(200);
      expect(ok.headers.get('access-control-allow-origin')).toBe('*');
      expect(ok.headers.get('access-control-allow-credentials')).toBeNull();
    });

    it('does not open the rest of the API to other websites', async () => {
      const allowed = async (path: string) => {
        const res = await fetch(issuer + path, {
          method: 'OPTIONS',
          headers: {
            Origin: SITE,
            'Access-Control-Request-Method': 'POST',
            'Access-Control-Request-Headers': 'content-type',
          },
        });
        return [SITE, '*'].includes(
          res.headers.get('access-control-allow-origin'),
        );
      };
      expect(await allowed('/oauth/token')).toBe(true);
      for (const path of ['/auth/login', '/auth/refresh', '/oauth/authorize']) {
        expect(await allowed(path)).toBe(false);
      }
    });
  });

  describe('logging out through the browser', () => {
    const open = (url: URL) => fetch(url, { redirect: 'manual' });
    const isLoggedIn = async (accessToken: string) =>
      (await userInfo(accessToken)).status === 200;

    it('ends the session and returns to the app', async () => {
      const { tokens } = await logIn('openid');
      const url = oidc.buildEndSessionUrl(shop, {
        id_token_hint: tokens.id_token,
        post_logout_redirect_uri: AFTER_LOGOUT,
        state: 'a&b',
      });
      const res = await open(url);
      expect(res.status).toBe(303);
      expect(res.headers.get('location')).toBe(`${AFTER_LOGOUT}&state=a%26b`);
      expect(await isLoggedIn(tokens.access_token)).toBe(false);
      // Doing it again is harmless
      expect((await open(url)).status).toBe(303);
    });

    it('works with an expired ID token, and shows a page', async () => {
      const { tokens } = await logIn('openid');
      const { sub, sid } = tokens.claims();
      const { kid, privateKey } = await app.get(SigningKeysService).current();
      const expired = jwt.sign(
        { sub, sid },
        {
          algorithm: 'RS256',
          privateKey,
          keyid: kid,
          issuer,
          audience: clientId,
          expiresIn: -60,
        },
      );
      const res = await open(
        oidc.buildEndSessionUrl(shop, { id_token_hint: expired }),
      );
      expect(res.status).toBe(200);
      expect(await res.text()).toContain('logged out of Shop');
      expect(await isLoggedIn(tokens.access_token)).toBe(false);
    });

    it('accepts a form as well', async () => {
      const { tokens } = await logIn('openid');
      const res = await fetch(`${issuer}/oauth/logout`, {
        method: 'POST',
        body: new URLSearchParams({ id_token_hint: tokens.id_token }),
      });
      expect(res.status).toBe(200);
      expect(await isLoggedIn(tokens.access_token)).toBe(false);
    });

    it('never redirects to an address that is not registered', async () => {
      const { tokens } = await logIn('openid');
      const res = await open(
        oidc.buildEndSessionUrl(shop, {
          id_token_hint: tokens.id_token,
          post_logout_redirect_uri: 'https://evil.example/',
        }),
      );
      expect(res.status).toBe(400);
      expect(res.headers.get('location')).toBeNull();
      expect(await isLoggedIn(tokens.access_token)).toBe(false);
    });

    it('logs nobody out without a genuine ID token of the app', async () => {
      const { tokens } = await logIn('openid');
      const attempts: Record<string, string>[] = [
        {},
        { id_token_hint: 'a.b.c' },
        { id_token_hint: tokens.access_token },
        { id_token_hint: tokens.id_token.slice(0, -6) + 'AAAAAA' },
        { id_token_hint: tokens.id_token, client_id: 'app_other' },
      ];
      for (const params of attempts) {
        const url = new URL('/oauth/logout', issuer);
        url.search = new URLSearchParams(params).toString();
        const res = await open(url);
        expect(res.status).toBe(400);
        expect(await res.text()).toContain('Can&#39;t log out');
      }
      expect(await isLoggedIn(tokens.access_token)).toBe(true);
    });
  });
});
