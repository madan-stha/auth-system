/**
 * Replaces the key that signs access tokens:  npm run keys:rotate
 * If the current key has leaked:              npm run keys:rotate -- --immediate
 */
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { SigningKeysService } from './signing-keys.service';

async function main() {
  const args = process.argv.slice(2);
  const unknown = args.filter((arg) => arg !== '--immediate');
  if (unknown.length > 0) {
    throw new Error(`Unknown option ${unknown.join(' ')}`);
  }

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  try {
    const key = await app
      .get(SigningKeysService)
      .rotate({ immediate: args.includes('--immediate') });
    console.log(
      `New signing key ${key.kid}, in use from ${key.activeFrom.toISOString()}`,
    );
  } finally {
    await app.close();
  }
}

main().catch((err) => {
  new Logger('RotateKeys').error(
    err instanceof Error ? err.stack : String(err),
  );
  process.exitCode = 1;
});
