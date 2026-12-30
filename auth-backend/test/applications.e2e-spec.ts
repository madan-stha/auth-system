import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { Application } from '../src/applications/application.entity';
import { hashClientSecret } from '../src/applications/applications.service';
import { User } from '../src/users/user.entity';
import { createTestApp } from './utils/create-test-app';

describe('Applications (e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let db: DataSource;
  let alice: string;
  let bob: string;

  const password = 'Valid-passw0rd';
  const callback = 'https://myshop.example/callback';

  async function signUp(email: string): Promise<string> {
    await http.post('/users/register').send({ email, password }).expect(201);
    const res = await http.post('/auth/login').send({ email, password });
    return `Bearer ${res.body.access_token}`;
  }

  async function createApp(token: string, name = 'My Shop') {
    const res = await http
      .post('/applications')
      .set('Authorization', token)
      .send({ name, redirectUrls: [callback] })
      .expect(201);
    return res.body as { clientId: string; clientSecret: string };
  }

  const storedHash = async (clientId: string) =>
    (
      await db.getRepository(Application).findOneOrFail({
        where: { clientId },
        select: { id: true, clientSecretHash: true },
      })
    ).clientSecretHash;

  beforeAll(async () => {
    app = await createTestApp();
    http = request(app.getHttpServer());
    db = app.get(DataSource);
    alice = await signUp('alice@example.com');
    bob = await signUp('bob@example.com');
  });

  afterAll(async () => {
    await app.close();
  });

  it.each([
    ['get', '/applications'],
    ['post', '/applications'],
    ['get', '/applications/app_x'],
    ['patch', '/applications/app_x'],
    ['delete', '/applications/app_x'],
    ['post', '/applications/app_x/rotate-secret'],
  ] as const)('requires a login: %s %s', async (method, path) => {
    await http[method](path).expect(401);
  });

  describe('creating an app', () => {
    it('returns the client id and secret, and nothing internal', async () => {
      const res = await http
        .post('/applications')
        .set('Authorization', alice)
        .send({ name: '  My Shop  ', redirectUrls: [callback] })
        .expect(201);

      expect(res.body).toEqual({
        clientId: expect.stringMatching(/^app_[0-9a-f]{24}$/),
        clientSecret: expect.stringMatching(/^secret_[\w-]{43}$/),
        name: 'My Shop',
        type: 'confidential',
        redirectUrls: [callback],
        postLogoutRedirectUrls: [],
        allowedOrigins: [],
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      });
      expect(res.headers['cache-control']).toBe('no-store');
    });

    it('stores only a hash of the secret and never shows it again', async () => {
      const { clientId, clientSecret } = await createApp(alice);
      expect(await storedHash(clientId)).toBe(hashClientSecret(clientSecret));

      const one = await http
        .get(`/applications/${clientId}`)
        .set('Authorization', alice)
        .expect(200);
      const all = await http
        .get('/applications')
        .set('Authorization', alice)
        .expect(200);
      for (const body of [one.body, ...all.body]) {
        expect(Object.keys(body).sort()).toEqual([
          'allowedOrigins',
          'clientId',
          'createdAt',
          'name',
          'postLogoutRedirectUrls',
          'redirectUrls',
          'type',
          'updatedAt',
        ]);
      }
    });

    it('allows redirect URLs to be added later', async () => {
      const res = await http
        .post('/applications')
        .set('Authorization', alice)
        .send({ name: 'No URLs yet' })
        .expect(201);
      expect(res.body.redirectUrls).toEqual([]);
    });

    it.each([
      ['a missing name', {}],
      ['a blank name', { name: '   ' }],
      ['a long name', { name: 'x'.repeat(101) }],
      ['an http URL', { name: 'A', redirectUrls: ['http://shop.example'] }],
      ['one bad URL of two', { name: 'A', redirectUrls: [callback, 'nope'] }],
      ['duplicate URLs', { name: 'A', redirectUrls: [callback, callback] }],
      ['null URLs', { name: 'A', redirectUrls: null }],
      ['a string instead of a list', { name: 'A', redirectUrls: callback }],
      [
        'too many URLs',
        {
          name: 'A',
          redirectUrls: Array.from({ length: 11 }, (_, i) => callback + i),
        },
      ],
      ['an unknown type', { name: 'A', type: 'secret' }],
      ['an origin with a path', { name: 'A', allowedOrigins: [callback] }],
      ['every origin', { name: 'A', allowedOrigins: ['*'] }],
      ['a bad logout URL', { name: 'A', postLogoutRedirectUrls: ['nope'] }],
      ['a chosen client id', { name: 'A', clientId: 'app_mine' }],
      ['a chosen owner', { name: 'A', owner: { id: 1 } }],
    ])('rejects %s', async (_case, body) => {
      await http
        .post('/applications')
        .set('Authorization', alice)
        .send(body)
        .expect(400);
    });
  });

  it('gives a public app no secret, now or later', async () => {
    const created = await http
      .post('/applications')
      .set('Authorization', alice)
      .send({ name: 'Browser app', type: 'public' })
      .expect(201);
    expect(created.body.type).toBe('public');
    expect(created.body).not.toHaveProperty('clientSecret');
    const { clientId } = created.body;
    expect(await storedHash(clientId)).toBeNull();

    await http
      .post(`/applications/${clientId}/rotate-secret`)
      .set('Authorization', alice)
      .expect(400);
    await http
      .patch(`/applications/${clientId}`)
      .set('Authorization', alice)
      .send({ type: 'confidential' })
      .expect(400);
  });

  describe('changing an app', () => {
    it('updates the origins and logout URLs', async () => {
      const { clientId } = await createApp(alice);
      const lists = {
        allowedOrigins: ['https://myshop.example'],
        postLogoutRedirectUrls: ['https://myshop.example/'],
      };
      const res = await http
        .patch(`/applications/${clientId}`)
        .set('Authorization', alice)
        .send(lists)
        .expect(200);
      expect(res.body).toMatchObject({ ...lists, redirectUrls: [callback] });
    });

    it('updates only the fields that were sent', async () => {
      const { clientId } = await createApp(alice);
      const renamed = await http
        .patch(`/applications/${clientId}`)
        .set('Authorization', alice)
        .send({ name: 'Renamed' })
        .expect(200);
      expect(renamed.body).toMatchObject({
        name: 'Renamed',
        redirectUrls: [callback],
      });

      const moved = await http
        .patch(`/applications/${clientId}`)
        .set('Authorization', alice)
        .send({ redirectUrls: ['http://localhost:4000/callback'] })
        .expect(200);
      expect(moved.body).toMatchObject({
        name: 'Renamed',
        redirectUrls: ['http://localhost:4000/callback'],
      });
    });

    it('accepts an empty change', async () => {
      const { clientId } = await createApp(alice);
      await http
        .patch(`/applications/${clientId}`)
        .set('Authorization', alice)
        .send({})
        .expect(200);
    });

    it.each([{ name: null }, { name: ' ' }, { redirectUrls: null }])(
      'rejects %j',
      async (body) => {
        const { clientId } = await createApp(alice);
        await http
          .patch(`/applications/${clientId}`)
          .set('Authorization', alice)
          .send(body)
          .expect(400);
      },
    );

    it('replaces the secret when it is rotated', async () => {
      const { clientId, clientSecret } = await createApp(alice);
      const res = await http
        .post(`/applications/${clientId}/rotate-secret`)
        .set('Authorization', alice)
        .expect(201);

      expect(res.body.clientId).toBe(clientId);
      expect(res.body.clientSecret).not.toBe(clientSecret);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(await storedHash(clientId)).toBe(
        hashClientSecret(res.body.clientSecret),
      );
    });

    it('deletes an app', async () => {
      const { clientId } = await createApp(alice);
      const url = `/applications/${clientId}`;
      await http.delete(url).set('Authorization', alice).expect(204);
      await http.get(url).set('Authorization', alice).expect(404);
      await http.delete(url).set('Authorization', alice).expect(404);
    });
  });

  describe("another developer's app", () => {
    it('is not in the list', async () => {
      const mine = await createApp(bob, "Bob's app");
      await createApp(alice);
      const res = await http
        .get('/applications')
        .set('Authorization', bob)
        .expect(200);
      expect(res.body.map((a) => a.clientId)).toEqual([mine.clientId]);
    });

    it('answers 404 to every action and stays unchanged', async () => {
      const { clientId, clientSecret } = await createApp(alice, 'Private');
      const url = `/applications/${clientId}`;

      await http.get(url).set('Authorization', bob).expect(404);
      await http
        .patch(url)
        .set('Authorization', bob)
        .send({ name: 'Stolen' })
        .expect(404);
      await http
        .post(`${url}/rotate-secret`)
        .set('Authorization', bob)
        .expect(404);
      await http.delete(url).set('Authorization', bob).expect(404);

      const res = await http.get(url).set('Authorization', alice).expect(200);
      expect(res.body.name).toBe('Private');
      expect(await storedHash(clientId)).toBe(hashClientSecret(clientSecret));
    });
  });

  it('deletes the apps of a deleted developer account', async () => {
    const carol = await signUp('carol@example.com');
    const { clientId } = await createApp(carol);
    await db.getRepository(User).delete({ email: 'carol@example.com' });
    expect(await db.getRepository(Application).countBy({ clientId })).toBe(0);
  });
});
