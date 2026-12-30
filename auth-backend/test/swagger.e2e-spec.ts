import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './utils/create-test-app';
import { setupSwagger, SWAGGER_PATH } from '../src/swagger';

describe('Swagger docs (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp({}, setupSwagger);
  });

  afterAll(async () => {
    await app.close();
  });

  it('serves Swagger UI', async () => {
    const res = await request(app.getHttpServer())
      .get(`/${SWAGGER_PATH}`)
      .expect(200);

    expect(res.text).toContain('swagger-ui');
  });

  it('documents every endpoint in the OpenAPI document', async () => {
    const { body } = await request(app.getHttpServer())
      .get(`/${SWAGGER_PATH}-json`)
      .expect(200);

    expect(body.openapi).toMatch(/^3\./);
    expect(Object.keys(body.paths).sort()).toEqual([
      '/',
      '/.well-known/jwks.json',
      '/.well-known/openid-configuration',
      '/applications',
      '/applications/{clientId}',
      '/applications/{clientId}/rotate-secret',
      '/applications/{clientId}/users',
      '/applications/{clientId}/users/{userId}',
      '/auth/login',
      '/auth/logout',
      '/auth/logout-all',
      '/auth/refresh',
      '/auth/sessions',
      '/auth/sessions/{id}',
      '/oauth/authorize',
      '/oauth/logout',
      '/oauth/revoke',
      '/oauth/token',
      '/oauth/userinfo',
      '/users/me',
      '/users/register',
      '/users/summary',
    ]);
  });

  it('marks protected routes with bearer auth and documents request bodies', async () => {
    const { body } = await request(app.getHttpServer())
      .get(`/${SWAGGER_PATH}-json`)
      .expect(200);

    expect(body.paths['/users/me'].get.security).toEqual([
      { 'access-token': [] },
    ]);
    expect(body.paths['/users/summary'].get.responses).toHaveProperty('403');
    expect(body.components.schemas.RegisterDto.required).toEqual(
      expect.arrayContaining(['email', 'password']),
    );
    expect(body.components.schemas.ErrorResponseDto).toBeDefined();
  });
});
