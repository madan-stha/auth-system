import { buildDataSourceOptions } from './typeorm.config';

describe('database connection options', () => {
  const build = (env: Record<string, string>) =>
    buildDataSourceOptions((key) => env[key]) as {
      ssl?: object;
      extra: { allowPublicKeyRetrieval: boolean };
    };

  it.each([{}, { DB_HOST: 'localhost' }, { DB_HOST: '::1' }])(
    'connects without TLS on the same machine: %j',
    (env) => {
      expect(build(env).ssl).toBeUndefined();
      expect(build(env).extra.allowPublicKeyRetrieval).toBe(true);
    },
  );

  it.each(['db.example.com', '10.0.0.5', 'localhost.evil.example'])(
    'never risks the password without TLS on %s',
    (DB_HOST) => {
      expect(build({ DB_HOST }).extra.allowPublicKeyRetrieval).toBe(false);
    },
  );

  it('uses TLS with certificate checks when DB_SSL is true', () => {
    const options = build({ DB_HOST: 'db.example.com', DB_SSL: 'true' });
    expect(options.ssl).toEqual({});
    expect(options.extra.allowPublicKeyRetrieval).toBe(false);
  });
});
