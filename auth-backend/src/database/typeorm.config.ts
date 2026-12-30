import { join } from 'path';
import { DataSourceOptions } from 'typeorm';

type EnvGetter = (key: string) => string | undefined;

const LOOPBACK_HOSTS = ['127.0.0.1', 'localhost', '::1'];

/**
 * MySQL connection options shared by the Nest app (AppModule) and the
 * TypeORM CLI (data-source.ts), so both always use the same settings.
 *
 * The schema is managed only by migrations: `synchronize` is always off.
 */
export function buildDataSourceOptions(env: EnvGetter): DataSourceOptions {
  const host = env('DB_HOST') ?? '127.0.0.1';
  const useTls = env('DB_SSL')?.toLowerCase() === 'true';

  return {
    type: 'mysql',
    host,
    // Encrypts the connection and checks the server's certificate
    ...(useTls && { ssl: {} }),
    extra: {
      // Without TLS, MySQL sends the key that protects the password in the
      // open, so someone on the network could swap it and read the password.
      // That can't happen on the same machine; elsewhere DB_SSL is needed.
      allowPublicKeyRetrieval: !useTls && LOOPBACK_HOSTS.includes(host),
    },
    port: Number(env('DB_PORT') ?? 3306),
    username: env('DB_USERNAME'),
    password: env('DB_PASSWORD'),
    database: env('DB_NAME'),
    entities: [join(__dirname, '..', '**', '*.entity.{ts,js}')],
    migrations: [join(__dirname, 'migrations', '*.{ts,js}')],
    migrationsTableName: 'migrations',
    synchronize: false,
  };
}
