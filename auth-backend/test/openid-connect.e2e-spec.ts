import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createServer } from 'http';
import { AddressInfo } from 'net';
import * as oidc from 'openid-client';
import {
  AccessTokenService,
  DEVELOPER_AUDIENCE,
} from '../src/keys/access-token.service';
import { createTestApp } from './utils/create-test-app';

const CALLBACK = 'http://localhost:4000/callback';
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
  let client: oidc.Configuration;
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
  async function logIn(scope?: string) {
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
      { name: 'Shop', redirectUrls: [CALLBACK] },
      access_token,
    );
    clientId = created.clientId;
    client = await oidc.discovery(
      new URL(issuer),
      clientId,
      created.clientSecret,
      undefined,
      // Tests have no HTTPS. Also check signatures, not only the connection.
      {
        execute: [oidc.allowInsecureRequests, oidc.enableNonRepudiationChecks],
      },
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
      await oidc.fetchUserInfo(client, tokens.access_token, claims.sub),
    ).toEqual({ sub: claims.sub, email, email_verified: false, name: 'Sam' });

    const refreshed = await oidc.refreshTokenGrant(
      client,
      tokens.refresh_token,
    );
    expect(refreshed.claims()).toMatchObject({
      sub: claims.sub,
      auth_time: claims.auth_time,
    });

    await oidc.tokenRevocation(client, refreshed.refresh_token);
    expect((await userInfo(refreshed.access_token)).status).toBe(401);
    await expect(
      oidc.refreshTokenGrant(client, refreshed.refresh_token),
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
    const url = oidc.buildAuthorizationUrl(client, {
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
});
