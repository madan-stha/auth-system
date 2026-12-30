import { durationToSeconds } from './duration';
import { envValidationSchema } from './env.validation';

const base = {
  CORS_ORIGIN: 'http://localhost:5173',
  DB_USERNAME: 'u',
  DB_PASSWORD: 'p',
  DB_NAME: 'd',
  KEY_ENCRYPTION_SECRET: 'k'.repeat(32),
  JWT_REFRESH_SECRET: 'r'.repeat(32),
};
const validate = (env: object) =>
  envValidationSchema.validate({ ...base, ...env });

describe('environment validation', () => {
  it('has local defaults for the issuer and access-token lifetime', () => {
    const { error, value } = validate({});
    expect(error).toBeUndefined();
    expect(value).toMatchObject({
      ISSUER_URL: 'http://localhost:3000',
      JWT_ACCESS_TTL: '15m',
    });
  });

  it.each([
    ['a missing issuer in production', { NODE_ENV: 'production' }],
    ['an issuer with a trailing slash', { ISSUER_URL: 'https://a.example/' }],
    ['an issuer that is not a URL', { ISSUER_URL: 'auth' }],
    ['a short encryption secret', { KEY_ENCRYPTION_SECRET: 'short' }],
    ['one secret used twice', { JWT_REFRESH_SECRET: 'k'.repeat(32) }],
    ['a lifetime without a unit', { JWT_ACCESS_TTL: '900' }],
  ])('rejects %s', (_case, env) => {
    expect(validate(env).error).toBeDefined();
  });

  it('accepts a production issuer', () => {
    const env = { NODE_ENV: 'production', ISSUER_URL: 'https://a.example' };
    expect(validate(env).error).toBeUndefined();
  });
});

describe('durationToSeconds', () => {
  it.each([
    ['30s', 30],
    ['15m', 900],
    ['12h', 43_200],
    ['7d', 604_800],
  ])('%s is %i seconds', (text, seconds) => {
    expect(durationToSeconds(text)).toBe(seconds);
  });

  it.each(['900', '0m', '-1m', '1w', '15 m', ''])('refuses "%s"', (text) => {
    expect(() => durationToSeconds(text)).toThrow('Invalid duration');
  });
});
