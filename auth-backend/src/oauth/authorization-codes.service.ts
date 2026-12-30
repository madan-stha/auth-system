import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes } from 'crypto';
import { IsNull, LessThan, Repository } from 'typeorm';
import { AppUser } from '../app-users/app-user.entity';
import { Application } from '../applications/application.entity';
import { AuthorizationCode } from './authorization-code.entity';
import { OAuthError } from './oauth-error';

export const CODE_LIFETIME_MS = 60_000;

const sha256 = (text: string) => createHash('sha256').update(text);

@Injectable()
export class AuthorizationCodesService {
  private readonly logger = new Logger(AuthorizationCodesService.name);

  constructor(
    @InjectRepository(AuthorizationCode)
    private readonly codesRepo: Repository<AuthorizationCode>,
  ) {}

  /** Creates a code for a user who has just logged in to an app. */
  async issue(
    app: Application,
    user: AppUser,
    redirectUri: string,
    codeChallenge: string,
  ): Promise<string> {
    const code = randomBytes(32).toString('base64url');
    await this.codesRepo.save(
      this.codesRepo.create({
        codeHash: sha256(code).digest('hex'),
        application: { id: app.id },
        user: { id: user.id },
        redirectUri,
        codeChallenge,
        expiresAt: new Date(Date.now() + CODE_LIFETIME_MS),
        usedAt: null,
      }),
    );
    return code;
  }

  /**
   * Exchanges a code for its user. Any attempt by the right app uses the
   * code up, even a failed one, so a stolen code can't be tried repeatedly.
   * Another app's attempt doesn't touch it.
   */
  async redeem(
    app: Application,
    code: string,
    redirectUri: string,
    codeVerifier: string,
  ): Promise<AppUser> {
    // The app gets one message for every failure; the reason isn't its business
    const invalid = new OAuthError(
      'invalid_grant',
      'The code is invalid, expired or already used',
    );
    const found = await this.codesRepo.findOne({
      where: {
        codeHash: sha256(code).digest('hex'),
        application: { id: app.id },
      },
      relations: { user: true },
    });
    if (!found) throw invalid;

    // Atomic, so of two simultaneous exchanges only one succeeds
    const claim = await this.codesRepo.update(
      { id: found.id, usedAt: IsNull() },
      { usedAt: new Date() },
    );
    if (!claim.affected) {
      this.logger.warn(`Authorization code replayed for app ${app.clientId}`);
      throw invalid;
    }
    if (
      found.expiresAt.getTime() <= Date.now() ||
      found.redirectUri !== redirectUri ||
      found.codeChallenge !== sha256(codeVerifier).digest('base64url')
    ) {
      throw invalid;
    }
    return found.user;
  }

  @Cron(CronExpression.EVERY_HOUR, { name: 'authorization-code-cleanup' })
  async deleteExpired(): Promise<void> {
    try {
      await this.codesRepo.delete({ expiresAt: LessThan(new Date()) });
    } catch (err) {
      this.logger.error(
        'Authorization code cleanup failed',
        err instanceof Error ? err.stack : String(err),
      );
    }
  }
}
