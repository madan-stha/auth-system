import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { createPublicKey, generateKeyPair, randomUUID } from 'crypto';
import { IsNull, LessThanOrEqual, Repository } from 'typeorm';
import { promisify } from 'util';
import { durationToSeconds } from '../config/duration';
import { decryptPrivateKey, encryptPrivateKey } from './key-encryption';
import { PublicJwk, SigningKey } from './signing-key.entity';

/** How long verifiers may cache the published keys. */
export const JWKS_MAX_AGE_SECONDS = 300;

/** Other API instances notice a rotation within this time. */
const CACHE_MS = 60_000;

/**
 * A new key is published this long before it signs anything, so that every
 * verifier's cached copy has expired and already includes it.
 */
export const ACTIVATION_DELAY_MS = 2 * JWKS_MAX_AGE_SECONDS * 1000;

/** Extra time a replaced key stays published, for clock differences. */
const EXPIRY_MARGIN_MS = 5 * 60_000;

/** MySQL rounds datetimes to whole seconds, possibly into the future. */
const wholeSecond = (ms: number) => new Date(Math.floor(ms / 1000) * 1000);

@Injectable()
export class SigningKeysService {
  private readonly logger = new Logger(SigningKeysService.name);
  private readonly encryptionSecret: string;
  private readonly accessTtlMs: number;

  private cache: { keys: SigningKey[]; loadedAt: number } | null = null;
  private loading: Promise<SigningKey[]> | null = null;
  private readonly privateKeys = new Map<string, string>();

  constructor(
    config: ConfigService,
    @InjectRepository(SigningKey)
    private readonly keysRepo: Repository<SigningKey>,
  ) {
    this.encryptionSecret = config.getOrThrow<string>('KEY_ENCRYPTION_SECRET');
    this.accessTtlMs =
      durationToSeconds(config.getOrThrow<string>('JWT_ACCESS_TTL')) * 1000;
  }

  /** The key that signs new tokens. */
  async current(): Promise<{ kid: string; privateKey: string }> {
    const now = Date.now();
    const active = (await this.published()).filter(
      (key) => key.activeFrom.getTime() <= now,
    );
    // Keys are ordered by activeFrom, so the last active one is the newest
    const key = active[active.length - 1];
    if (!key) throw new Error('No active signing key');
    return { kid: key.kid, privateKey: this.decrypt(key) };
  }

  /** PEM public key for a key id, or null if it isn't (or no longer) valid. */
  async publicKey(kid: string): Promise<string | null> {
    const find = (keys: SigningKey[]) => keys.find((key) => key.kid === kid);
    // An unknown id may be a key that another instance has just created
    const key = find(await this.published()) ?? find(await this.reload());
    if (!key) return null;
    return createPublicKey({ key: { ...key.publicJwk }, format: 'jwk' })
      .export({ type: 'spki', format: 'pem' })
      .toString();
  }

  /** Every key that a verifier may need, including the next one. */
  async jwks(): Promise<{ keys: PublicJwk[] }> {
    return { keys: (await this.published()).map((key) => key.publicJwk) };
  }

  /**
   * Replaces the signing key. Normally the new key is published first and
   * takes over after ACTIVATION_DELAY_MS, and the old one stays published
   * until its last token has expired, so nobody is logged out.
   *
   * `immediate` is for a leaked key: the old keys are deleted and access
   * tokens signed with them stop working. Clients recover by refreshing.
   */
  async rotate({ immediate = false } = {}): Promise<SigningKey> {
    // Makes sure some key can sign until the new one becomes active
    await this.reload();
    const next = await this.generate(
      Date.now() + (immediate ? 0 : ACTIVATION_DELAY_MS),
    );
    await this.keysRepo.manager.transaction(async (manager) => {
      const repo = manager.getRepository(SigningKey);
      if (immediate) {
        await repo.createQueryBuilder().delete().execute();
      } else {
        await repo.update(
          { expiresAt: IsNull() },
          {
            expiresAt: wholeSecond(
              next.activeFrom.getTime() + this.accessTtlMs + EXPIRY_MARGIN_MS,
            ),
          },
        );
      }
      await repo.save(next);
    });
    this.privateKeys.clear();
    await this.reload();
    return next;
  }

  @Cron(CronExpression.EVERY_HOUR, { name: 'signing-key-cleanup' })
  async deleteExpired(): Promise<void> {
    try {
      await this.keysRepo.delete({ expiresAt: LessThanOrEqual(new Date()) });
    } catch (err) {
      this.logger.error(
        'Signing key cleanup failed',
        err instanceof Error ? err.stack : String(err),
      );
    }
  }

  /** Reads the keys from the database, creating the first one if needed. */
  reload(): Promise<SigningKey[]> {
    // Requests that arrive while a load is running share it
    this.loading ??= this.load().finally(() => {
      this.loading = null;
    });
    return this.loading;
  }

  private async load(): Promise<SigningKey[]> {
    let keys = await this.keysRepo.find({
      order: { activeFrom: 'ASC', id: 'ASC' },
    });
    if (keys.length === 0) {
      // If two instances do this at once both keys are published and valid,
      // and the newer one signs.
      keys = [await this.keysRepo.save(await this.generate(Date.now()))];
      this.logger.log(`Created the first signing key ${keys[0].kid}`);
    }
    this.cache = { keys, loadedAt: Date.now() };
    return this.unexpired(keys);
  }

  private async published(): Promise<SigningKey[]> {
    const { cache } = this;
    if (!cache || Date.now() - cache.loadedAt > CACHE_MS) return this.reload();
    return this.unexpired(cache.keys);
  }

  private unexpired(keys: SigningKey[]): SigningKey[] {
    const now = Date.now();
    return keys.filter(
      (key) => !key.expiresAt || key.expiresAt.getTime() > now,
    );
  }

  private async generate(activeFrom: number): Promise<SigningKey> {
    const kid = randomUUID();
    const pair = await promisify(generateKeyPair)('rsa', {
      modulusLength: 2048,
    });
    const { n, e } = pair.publicKey.export({ format: 'jwk' });
    const pem = pair.privateKey
      .export({ type: 'pkcs8', format: 'pem' })
      .toString();
    return this.keysRepo.create({
      kid,
      publicJwk: { kty: 'RSA', n, e, kid, use: 'sig', alg: 'RS256' },
      encryptedPrivateKey: encryptPrivateKey(pem, kid, this.encryptionSecret),
      activeFrom: wholeSecond(activeFrom),
      expiresAt: null,
    });
  }

  private decrypt(key: SigningKey): string {
    let pem = this.privateKeys.get(key.kid);
    if (!pem) {
      try {
        pem = decryptPrivateKey(
          key.encryptedPrivateKey,
          key.kid,
          this.encryptionSecret,
        );
      } catch {
        throw new Error(
          `Can't decrypt signing key ${key.kid}. Was KEY_ENCRYPTION_SECRET changed? ` +
            'Restore it, or run "npm run keys:rotate -- --immediate".',
        );
      }
      this.privateKeys.set(key.kid, pem);
    }
    return pem;
  }
}
