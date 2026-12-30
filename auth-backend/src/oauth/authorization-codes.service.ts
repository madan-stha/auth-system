import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes, randomUUID } from 'crypto';
import { IsNull, LessThan, Repository } from 'typeorm';
import { AppUser } from '../app-users/app-user.entity';
import { Application } from '../applications/application.entity';
import { AppSessionsService, SessionStart } from './app-sessions.service';
import { AuthorizationCode } from './authorization-code.entity';
import { AuthorizeRequest } from './authorize-request';
import { OAuthError } from './oauth-error';

export const CODE_LIFETIME_MS = 60_000;

const sha256 = (text: string) => createHash('sha256').update(text);

@Injectable()
export class AuthorizationCodesService {
  private readonly logger = new Logger(AuthorizationCodesService.name);

  constructor(
    @InjectRepository(AuthorizationCode)
    private readonly codesRepo: Repository<AuthorizationCode>,
    private readonly sessions: AppSessionsService,
  ) {}

  /** Creates a code for a user who has just logged in to an app. */
  async issue(
    user: AppUser,
    request: AuthorizeRequest,
    browser: { userAgent?: string; ip?: string },
  ): Promise<string> {
    const code = randomBytes(32).toString('base64url');
    await this.codesRepo.save(
      this.codesRepo.create({
        codeHash: sha256(code).digest('hex'),
        application: { id: request.app.id },
        user: { id: user.id },
        redirectUri: request.redirectUri,
        codeChallenge: request.codeChallenge,
        scope: request.scope,
        nonce: request.nonce ?? null,
        sessionId: randomUUID(),
        userAgent: browser.userAgent?.slice(0, 255) ?? null,
        ip: browser.ip?.slice(0, 45) ?? null,
        expiresAt: new Date(Date.now() + CODE_LIFETIME_MS),
        usedAt: null,
      }),
    );
    return code;
  }

  /**
   * Exchanges a code for the login it stands for. Any attempt by the right
   * app uses the code up, even a failed one, so a stolen code can't be tried
   * repeatedly.
   * Another app's attempt doesn't touch it. A second attempt also ends the
   * session that the first one started, since the code may have been stolen.
   */
  async redeem(
    app: Application,
    code: string,
    redirectUri: string,
    codeVerifier: string,
  ): Promise<SessionStart & { nonce: string | null }> {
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
      await this.sessions.end(found.sessionId);
      throw invalid;
    }
    if (
      found.expiresAt.getTime() <= Date.now() ||
      found.redirectUri !== redirectUri ||
      found.codeChallenge !== sha256(codeVerifier).digest('base64url')
    ) {
      throw invalid;
    }
    return {
      user: found.user,
      sessionId: found.sessionId,
      scope: found.scope,
      nonce: found.nonce,
      userAgent: found.userAgent,
      ip: found.ip,
    };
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
