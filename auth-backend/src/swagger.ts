import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { REFRESH_COOKIE } from './auth/auth.service';

export const SWAGGER_PATH = 'api/docs';

/**
 * Serves interactive API docs at /api/docs and the raw OpenAPI document
 * at /api/docs-json. Shared by main.ts and the e2e tests.
 */
export function setupSwagger(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle('Auth System API')
    .setDescription(
      'JWT authentication with short-lived access tokens, rotating refresh ' +
        'tokens in an httpOnly cookie, per-device sessions and role-based ' +
        'access control.\n\n' +
        'To try a protected endpoint: call `POST /auth/login`, copy ' +
        '`access_token` from the response, click **Authorize** and paste it.',
    )
    .setVersion('1.0')
    .addBearerAuth(
      { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      'access-token',
    )
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: "Access token of an app's user, from /oauth/token",
      },
      'app-access-token',
    )
    .addBasicAuth(
      {
        type: 'http',
        scheme: 'basic',
        description: 'Client id and secret of a registered app',
      },
      'client',
    )
    .addCookieAuth(REFRESH_COOKIE, {
      type: 'apiKey',
      in: 'cookie',
      description: 'Refresh token, set by login and refresh (httpOnly)',
    })
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup(SWAGGER_PATH, app, document, {
    jsonDocumentUrl: `${SWAGGER_PATH}-json`,
    swaggerOptions: { persistAuthorization: true },
  });
}
