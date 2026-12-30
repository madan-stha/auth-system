import * as Joi from 'joi';
import { DURATION_PATTERN } from './duration';

/**
 * Every environment variable the API reads, validated at startup.
 * The app refuses to boot if a required value is missing or invalid,
 * so misconfiguration fails fast instead of at the first request.
 */
export const envValidationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'production', 'test')
    .default('development'),
  PORT: Joi.number().port().default(3000),

  // Comma-separated list of allowed browser origins, e.g. "http://localhost:5173"
  CORS_ORIGIN: Joi.string().required(),

  DB_HOST: Joi.string().default('127.0.0.1'),
  DB_PORT: Joi.number().port().default(3306),
  DB_USERNAME: Joi.string().required(),
  DB_PASSWORD: Joi.string().allow('').required(),
  DB_NAME: Joi.string().required(),
  // Needed when the database is on another machine
  DB_SSL: Joi.boolean().default(false),

  // Public URL of this API, put in every access token as its issuer (`iss`).
  // Must be set in production, where the local default would be wrong.
  ISSUER_URL: Joi.string()
    .uri({ scheme: ['http', 'https'] })
    .pattern(/[^/]$/, 'no trailing slash')
    .when('NODE_ENV', {
      is: 'production',
      then: Joi.required(),
      otherwise: Joi.string().default('http://localhost:3000'),
    }),

  // Access tokens are signed with key pairs stored in the database. This
  // secret encrypts their private halves; changing it makes them unreadable.
  KEY_ENCRYPTION_SECRET: Joi.string().min(32).required(),
  // Refresh tokens are only ever read by this API, so they use a secret.
  JWT_REFRESH_SECRET: Joi.string()
    .min(32)
    .required()
    .invalid(Joi.ref('KEY_ENCRYPTION_SECRET'))
    .messages({
      'any.invalid':
        'JWT_REFRESH_SECRET must differ from KEY_ENCRYPTION_SECRET',
    }),
  JWT_ACCESS_TTL: Joi.string()
    .pattern(DURATION_PATTERN, 'a duration such as 15m')
    .default('15m'),
  JWT_REFRESH_TTL_DAYS: Joi.number().integer().min(1).default(7),
  // A rotated refresh token presented again within this many seconds is only
  // rejected (usually two tabs refreshing at once). After that, reuse is
  // treated as theft and the whole session is revoked. 0 disables the grace.
  REFRESH_REUSE_GRACE_SECONDS: Joi.number().integer().min(0).default(10),

  // Per-IP rate limits, counted over a window of RATE_LIMIT_TTL_SECONDS.
  RATE_LIMIT_TTL_SECONDS: Joi.number().integer().min(1).default(60),
  RATE_LIMIT_MAX: Joi.number().integer().min(1).default(100),
  // Stricter limit for login and sign-up (brute-force protection).
  AUTH_RATE_LIMIT_MAX: Joi.number().integer().min(1).default(5),

  // Serve Swagger UI at /api/docs. On by default; set to false to hide the
  // docs on a public production deployment.
  SWAGGER_ENABLED: Joi.boolean().default(true),
});
