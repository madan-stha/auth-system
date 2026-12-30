import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { durationToSeconds } from '../config/duration';
import { SigningKeysService } from './signing-keys.service';

/**
 * Audience of tokens for this API itself (developer accounts). Tokens for a
 * registered app use its client id instead, so they are never accepted here.
 */
export const DEVELOPER_AUDIENCE = 'auth-system';

/** Signs access tokens with the current private key (RS256). */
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

  async sign(
    claims: { sub: string } & Record<string, unknown>,
    audience: string,
  ): Promise<string> {
    const { kid, privateKey } = await this.signingKeys.current();
    return this.jwtService.sign(claims, {
      algorithm: 'RS256',
      privateKey,
      keyid: kid,
      issuer: this.issuer,
      audience,
      expiresIn: this.expiresIn,
    });
  }
}
