import { ConflictException, INestApplication } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppUser } from '../src/app-users/app-user.entity';
import { AppUsersService } from '../src/app-users/app-users.service';
import { Application } from '../src/applications/application.entity';
import { createTestApp } from './utils/create-test-app';

describe('App users (e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let db: DataSource;
  let appUsers: AppUsersService;
  let alice: string;
  let bob: string;

  const password = 'Valid-passw0rd';
  const email = 'customer@example.com';

  async function signUp(developer: string): Promise<string> {
    const body = { email: developer, password };
    await http.post('/users/register').send(body).expect(201);
    const res = await http.post('/auth/login').send(body).expect(201);
    return `Bearer ${res.body.access_token}`;
  }

  /** Registers an app; returns its internal id and its users URL. */
  async function createApp(token: string) {
    const res = await http
      .post('/applications')
      .set('Authorization', token)
      .send({ name: 'Shop' })
      .expect(201);
    const { clientId } = res.body;
    const { id } = await db
      .getRepository(Application)
      .findOneByOrFail({ clientId });
    return { id, appUrl: `/applications/${clientId}` };
  }

  const list = (url: string, token: string) =>
    http.get(`${url}/users`).set('Authorization', token);

  beforeAll(async () => {
    app = await createTestApp();
    http = request(app.getHttpServer());
    db = app.get(DataSource);
    appUsers = app.get(AppUsersService);
    alice = await signUp('alice@example.com');
    bob = await signUp('bob@example.com');
  });

  afterAll(async () => {
    await app.close();
  });

  it('requires a login', async () => {
    const { id, appUrl } = await createApp(alice);
    const user = await appUsers.register(id, email, password);
    await http.get(`${appUrl}/users`).expect(401);
    await http.get(`${appUrl}/users/${user.publicId}`).expect(401);
    await http.delete(`${appUrl}/users/${user.publicId}`).expect(401);
  });

  describe('separation between apps', () => {
    it('treats one email in two apps as two unrelated users', async () => {
      const first = await createApp(alice);
      const second = await createApp(alice);
      const a = await appUsers.register(first.id, email, 'First-passw0rd');
      const b = await appUsers.register(second.id, email, 'Second-passw0rd');
      expect(a.publicId).not.toBe(b.publicId);

      const hashOf = async (publicId: string) =>
        (
          await db.getRepository(AppUser).findOneOrFail({
            where: { publicId },
            select: { id: true, password: true },
          })
        ).password;
      expect(
        await bcrypt.compare('First-passw0rd', await hashOf(a.publicId)),
      ).toBe(true);
      expect(
        await bcrypt.compare('First-passw0rd', await hashOf(b.publicId)),
      ).toBe(false);

      await http
        .delete(`${first.appUrl}/users/${a.publicId}`)
        .set('Authorization', alice)
        .expect(204);
      const left = await list(second.appUrl, alice).expect(200);
      expect(left.body.users.map((u) => u.id)).toEqual([b.publicId]);
    });

    it('allows an email only once per app, even for simultaneous sign-ups', async () => {
      const { id, appUrl } = await createApp(alice);
      const results = await Promise.allSettled([
        appUsers.register(id, email, password),
        appUsers.register(id, email, password),
      ]);
      const failed = results.filter((r) => r.status === 'rejected');
      expect(failed).toHaveLength(1);
      expect((failed[0] as PromiseRejectedResult).reason).toBeInstanceOf(
        ConflictException,
      );
      expect((await list(appUrl, alice)).body.total).toBe(1);
    });

    it("does not find a user through the developer's other app", async () => {
      const first = await createApp(alice);
      const second = await createApp(alice);
      const user = await appUsers.register(first.id, email, password);
      const wrongUrl = `${second.appUrl}/users/${user.publicId}`;
      await http.get(wrongUrl).set('Authorization', alice).expect(404);
      await http.delete(wrongUrl).set('Authorization', alice).expect(404);
      expect((await list(first.appUrl, alice)).body.total).toBe(1);
    });

    it('does not let an app user log in as a developer', async () => {
      const { id } = await createApp(alice);
      await appUsers.register(id, 'only-app-user@example.com', password);
      await http
        .post('/auth/login')
        .send({ email: 'only-app-user@example.com', password })
        .expect(401);
    });
  });

  it("answers 404 for another developer's users and changes nothing", async () => {
    const { id, appUrl } = await createApp(alice);
    const user = await appUsers.register(id, email, password);
    const userUrl = `${appUrl}/users/${user.publicId}`;

    await list(appUrl, bob).expect(404);
    await http.get(userUrl).set('Authorization', bob).expect(404);
    await http.delete(userUrl).set('Authorization', bob).expect(404);

    await http.get(userUrl).set('Authorization', alice).expect(200);
  });

  describe('reading users', () => {
    it('returns only public fields', async () => {
      const { id, appUrl } = await createApp(alice);
      const user = await appUsers.register(id, email, password, 'Sam');
      const expected = {
        id: user.publicId,
        email,
        name: 'Sam',
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      };
      const one = await http
        .get(`${appUrl}/users/${user.publicId}`)
        .set('Authorization', alice)
        .expect(200);
      expect(one.body).toEqual(expected);
      const all = await list(appUrl, alice).expect(200);
      expect(all.body).toEqual({ total: 1, users: [expected] });
    });

    it('pages through users, newest first', async () => {
      const { id, appUrl } = await createApp(alice);
      for (const n of [1, 2, 3]) {
        await appUsers.register(id, `u${n}@example.com`, password);
      }
      const emails = async (query: object) => {
        const res = await list(appUrl, alice).query(query).expect(200);
        expect(res.body.total).toBe(3);
        return res.body.users.map((u) => u.email);
      };
      expect(await emails({ limit: 2 })).toEqual([
        'u3@example.com',
        'u2@example.com',
      ]);
      expect(await emails({ limit: 2, offset: 2 })).toEqual(['u1@example.com']);
    });

    it.each([
      { limit: 0 },
      { limit: 101 },
      { limit: 'all' },
      { offset: -1 },
      { offset: 1.5 },
      { ownerId: 1 },
    ])('rejects the query %j', async (query) => {
      const { appUrl } = await createApp(alice);
      await list(appUrl, alice).query(query).expect(400);
    });

    it('rejects a user id that is not a UUID', async () => {
      const { appUrl } = await createApp(alice);
      await http
        .get(`${appUrl}/users/1`)
        .set('Authorization', alice)
        .expect(400);
    });
  });

  it('deletes the users of a deleted app', async () => {
    const { id, appUrl } = await createApp(alice);
    const user = await appUsers.register(id, email, password);
    await http.delete(appUrl).set('Authorization', alice).expect(204);
    expect(
      await db.getRepository(AppUser).countBy({ publicId: user.publicId }),
    ).toBe(0);
  });
});
