import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JsonWebTokenError, JwtService } from '@nestjs/jwt';
import { durationToSeconds } from '../config/duration';
import { SigningKeysService } from './signing-keys.service';

/**
 * Audience of tokens for this API itself (developer accounts). Tokens for a
 * registered app use its client id instead, so they are never accepted here.
 */
export const DEVELOPER_AUDIENCE = 'auth-system';

/** Whose session a token of an app's user belongs to. */
export interface AppTokenClaims {
  sub: string;
  client_id: string;
  /** Session id */
  sid: string;
}

/** Signs access and ID tokens with the current private key (RS256). */
@Injectable()
export class AccessTokenService {
  private readonly issuer: string;
  /** Lifetime of the tokens in seconds. */
  readonly expiresIn: number;

  constructor(
    config: ConfigService,
    private readonly jwtService: JwtService,
    private readonly signingKeys: SigningKeysService,
  ) {
    this.issuer = config.getOrThrow<string>('ISSUER_URL');
    this.expiresIn = durationToSeconds(
      config.getOrThrow<string>('JWT_ACCESS_TTL'),
    );
  }

  /** `typ` marks access tokens (RFC 9068), so an ID token can't pass as one. */
  sign(
    claims: { sub: string } & Record<string, unknown>,
    audience: string,
  ): Promise<string> {
    return this.signAs('at+jwt', claims, audience);
  }

  /** Tells an app who logged in. Proves nothing to an API. */
  signIdToken(
    claims: { sub: string } & Record<string, unknown>,
    clientId: string,
  ): Promise<string> {
    return this.signAs('JWT', claims, clientId);
  }

  /** The claims of a valid access token of an app's user, or null. */
  async verifyForApp(token: string): Promise<AppTokenClaims | null> {
    const claims = await this.verifyAs('at+jwt', token);
    return claims?.sid && claims.client_id && claims.aud === claims.client_id
      ? { sub: claims.sub, sid: claims.sid, client_id: claims.client_id }
      : null;
  }

  /**
   * Whose session an ID token is about, or null if we didn't sign it. Also
   * reads expired ones: users often log out long after logging in.
   */
  async readIdToken(token: string): Promise<AppTokenClaims | null> {
    const claims = await this.verifyAs('JWT', token, true);
    return claims?.sid && typeof claims.aud === 'string'
      ? { sub: claims.sub, sid: claims.sid, client_id: claims.aud }
      : null;
  }

  private async verifyAs(typ: string, token: string, ignoreExpiration = false) {
    try {
      const header = this.jwtService.decode(token, { complete: true })?.header;
      if (header?.typ !== typ || typeof header.kid !== 'string') return null;
      const publicKey = await this.signingKeys.publicKey(header.kid);
      if (!publicKey) return null;
      return this.jwtService.verify(token, {
        publicKey,
        algorithms: ['RS256'],
        issuer: this.issuer,
        ignoreExpiration,
      });
    } catch (err) {
      // Anything but a bad token (e.g. the database is down) is a real error
      if (err instanceof JsonWebTokenError || err instanceof SyntaxError) {
        return null;
      }
      throw err;
    }
  }

  private async signAs(
    typ: string,
    claims: { sub: string } & Record<string, unknown>,
    audience: string,
  ): Promise<string> {
    const { kid, privateKey } = await this.signingKeys.current();
    return this.jwtService.sign(claims, {
      algorithm: 'RS256',
      header: { alg: 'RS256', typ },
      privateKey,
      keyid: kid,
      issuer: this.issuer,
      audience,
      expiresIn: this.expiresIn,
    });
  }
}
