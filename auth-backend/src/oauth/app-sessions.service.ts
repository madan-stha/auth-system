import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes } from 'crypto';
import { IsNull, LessThan, MoreThan, Repository } from 'typeorm';
import { AppUser } from '../app-users/app-user.entity';
import { Application } from '../applications/application.entity';
import { AppSession } from './app-session.entity';
import { OAuthError } from './oauth-error';

const DAY_MS = 24 * 60 * 60 * 1000;

const hashToken = (token: string) =>
  createHash('sha256').update(token).digest('hex');

/** "family.secret": the family stays the same, the secret is used once. */
const newToken = (family: string) =>
  `${family}.${randomBytes(32).toString('base64url')}`;

/** What the login page passes on to the session. */
export interface SessionStart {
  user: AppUser;
  sessionId: string;
  scope: string;
  userAgent: string | null;
  ip: string | null;
}

export interface ActiveSession {
  user: AppUser;
  sessionId: string;
  scope: string;
  startedAt: Date;
  refreshToken: string;
}

@Injectable()
export class AppSessionsService {
  private readonly logger = new Logger(AppSessionsService.name);
  private readonly lifetimeMs: number;
  private readonly reuseGraceMs: number;

  constructor(
    config: ConfigService,
    @InjectRepository(AppSession)
    private readonly sessionsRepo: Repository<AppSession>,
  ) {
    this.lifetimeMs =
      config.getOrThrow<number>('JWT_REFRESH_TTL_DAYS') * DAY_MS;
    this.reuseGraceMs =
      config.getOrThrow<number>('REFRESH_REUSE_GRACE_SECONDS') * 1000;
  }

  async start(login: SessionStart): Promise<ActiveSession> {
    const tokenFamily = randomBytes(16).toString('hex');
    const refreshToken = newToken(tokenFamily);
    const now = new Date();
    await this.sessionsRepo.save(
      this.sessionsRepo.create({
        publicId: login.sessionId,
        user: { id: login.user.id },
        tokenFamily,
        tokenHash: hashToken(refreshToken),
        scope: login.scope,
        startedAt: now,
        lastActiveAt: now,
        expiresAt: new Date(now.getTime() + this.lifetimeMs),
        revokedAt: null,
        userAgent: login.userAgent,
        ip: login.ip,
      }),
    );
    return {
      user: login.user,
      sessionId: login.sessionId,
      scope: login.scope,
      startedAt: now,
      refreshToken,
    };
  }

  /**
   * Swaps a refresh token for a new one. Presenting an already swapped token
   * means two parties hold it, so the session is ended. Shortly after the
   * swap it is only refused: that is almost always the app's own server
   * refreshing twice at once.
   */
  async refresh(
    app: Application,
    refreshToken: string,
  ): Promise<ActiveSession> {
    const invalid = new OAuthError(
      'invalid_grant',
      'The refresh token is invalid, expired or already used',
    );
    const session = await this.find(app, refreshToken);
    const now = new Date();
    if (!session || session.revokedAt || session.expiresAt <= now) {
      throw invalid;
    }

    const tokenHash = hashToken(refreshToken);
    if (session.tokenHash !== tokenHash) {
      const sinceSwap = now.getTime() - session.lastActiveAt.getTime();
      if (sinceSwap > this.reuseGraceMs) {
        this.logger.warn(
          `Refresh token reuse: ended session ${session.publicId}`,
        );
        await this.end(session.publicId);
      }
      throw invalid;
    }

    // Atomic: only succeeds if nobody swapped the token or ended the session
    const next = newToken(session.tokenFamily);
    const swap = await this.sessionsRepo.update(
      {
        id: session.id,
        tokenHash,
        revokedAt: IsNull(),
        expiresAt: MoreThan(now),
      },
      {
        tokenHash: hashToken(next),
        lastActiveAt: now,
        expiresAt: new Date(now.getTime() + this.lifetimeMs),
      },
    );
    if (!swap.affected) throw invalid;
    return {
      user: session.user,
      sessionId: session.publicId,
      scope: session.scope,
      startedAt: session.startedAt,
      refreshToken: next,
    };
  }

  /**
   * Logs the user out of one session of the app. An old token of the session
   * works too: whoever holds it may only end the session, not use it.
   */
  async endByToken(app: Application, refreshToken: string): Promise<void> {
    const session = await this.find(app, refreshToken);
    if (session) await this.end(session.publicId);
  }

  /** A session of the app that hasn't ended, with its user and app. */
  async findActive(
    sessionId: string,
    clientId: string,
  ): Promise<AppSession | null> {
    return this.sessionsRepo.findOne({
      where: {
        publicId: sessionId,
        revokedAt: IsNull(),
        expiresAt: MoreThan(new Date()),
        user: { application: { clientId } },
      },
      relations: { user: { application: true } },
    });
  }

  async end(sessionId: string): Promise<void> {
    await this.sessionsRepo.update(
      { publicId: sessionId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
  }

  @Cron(CronExpression.EVERY_HOUR, { name: 'app-session-cleanup' })
  async deleteExpired(): Promise<void> {
    try {
      await this.sessionsRepo.delete({ expiresAt: LessThan(new Date()) });
    } catch (err) {
      this.logger.error(
        'App session cleanup failed',
        err instanceof Error ? err.stack : String(err),
      );
    }
  }

  /** The session a token belongs or belonged to, if it is this app's. */
  private async find(
    app: Application,
    refreshToken: string,
  ): Promise<AppSession | null> {
    const [, tokenFamily] =
      /^([0-9a-f]{32})\.[\w-]{43}$/.exec(refreshToken) ?? [];
    if (!tokenFamily) return null;
    return this.sessionsRepo.findOne({
      where: { tokenFamily, user: { application: { id: app.id } } },
      relations: { user: true },
    });
  }
}
