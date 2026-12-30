import { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from '../../src/app.controller';
import { AppService } from '../../src/app.service';
import { AuthModule } from '../../src/auth/auth.module';
import { AppUser } from '../../src/app-users/app-user.entity';
import { AppUsersModule } from '../../src/app-users/app-users.module';
import { Application } from '../../src/applications/application.entity';
import { ApplicationsModule } from '../../src/applications/applications.module';
import { UsersModule } from '../../src/users/users.module';
import { User } from '../../src/users/user.entity';
import { RefreshToken } from '../../src/auth/refresh-token.entity';
import { SigningKey } from '../../src/keys/signing-key.entity';
import { AppSession } from '../../src/oauth/app-session.entity';
import { AuthorizationCode } from '../../src/oauth/authorization-code.entity';
import { OAuthModule } from '../../src/oauth/oauth.module';
import { RateLimitModule } from '../../src/common/rate-limit/rate-limit.module';
import { envValidationSchema } from '../../src/config/env.validation';
import { configureApp } from '../../src/app.setup';

export const TEST_ENV = {
  NODE_ENV: 'test',
  CORS_ORIGIN: 'http://localhost:5173',
  DB_USERNAME: 'unused',
  DB_PASSWORD: 'unused',
  DB_NAME: 'unused',
  ISSUER_URL: 'http://localhost:3000',
  KEY_ENCRYPTION_SECRET: 'test-key-encryption-0123456789abcdefghij',
  JWT_REFRESH_SECRET: 'test-refresh-secret-0123456789abcdefghijk',
  JWT_ACCESS_TTL: '15m',
  JWT_REFRESH_TTL_DAYS: '7',
  REFRESH_REUSE_GRACE_SECONDS: '10',
  // High limits so suites that log in many times aren't throttled;
  // rate-limit tests pass lower values to createTestApp().
  RATE_LIMIT_TTL_SECONDS: '60',
  RATE_LIMIT_MAX: '10000',
  AUTH_RATE_LIMIT_MAX: '10000',
};

export type TestEnv = Partial<Record<keyof typeof TEST_ENV, string>>;

/**
 * Builds the app with the same feature modules, rate limiting and config
 * validation as AppModule, but backed by an in-memory SQL database (sql.js)
 * so the e2e suite runs without MySQL. `env` overrides TEST_ENV values.
 */
export async function createTestApp(
  env: TestEnv = {},
  beforeInit?: (app: INestApplication) => void,
): Promise<INestApplication> {
  // ConfigModule.forRoot() validates process.env when it is called,
  // so the environment must be in place before the module is built.
  Object.assign(process.env, TEST_ENV, env);

  const moduleRef = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        ignoreEnvFile: true,
        validationSchema: envValidationSchema,
      }),
      TypeOrmModule.forRoot({
        type: 'sqljs',
        entities: [
          User,
          RefreshToken,
          Application,
          AppUser,
          SigningKey,
          AuthorizationCode,
          AppSession,
        ],
        synchronize: true,
        dropSchema: true,
        // Fail fast on schema errors instead of retrying until timeout
        retryAttempts: 0,
      }),
      RateLimitModule,
      UsersModule,
      AuthModule,
      ApplicationsModule,
      AppUsersModule,
      OAuthModule,
    ],
    controllers: [AppController],
    providers: [AppService],
  }).compile();

  const app = moduleRef.createNestApplication();
  configureApp(app);
  beforeInit?.(app);
  await app.init();
  return app;
}
