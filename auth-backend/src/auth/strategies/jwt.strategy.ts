import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { DEVELOPER_AUDIENCE } from '../../keys/access-token.service';
import { SigningKeysService } from '../../keys/signing-keys.service';
import { AccessTokenPayload, AuthUser } from '../auth-user';

/**
 * Accepts access tokens issued by this server for this API. The algorithm is
 * fixed, so a token can't choose how it is checked, and the audience keeps
 * out tokens that were issued to the users of a registered app.
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    config: ConfigService,
    jwtService: JwtService,
    signingKeys: SigningKeysService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      algorithms: ['RS256'],
      issuer: config.getOrThrow<string>('ISSUER_URL'),
      audience: DEVELOPER_AUDIENCE,
      secretOrKeyProvider: async (_req, token: string, done) => {
        try {
          const kid = jwtService.decode(token, { complete: true })?.header?.kid;
          const key =
            typeof kid === 'string' ? await signingKeys.publicKey(kid) : null;
          done(key ? null : new Error('Unknown signing key'), key ?? undefined);
        } catch (err) {
          done(err);
        }
      },
    });
  }

  async validate(payload: AccessTokenPayload): Promise<AuthUser> {
    return {
      id: Number(payload.sub),
      email: payload.email,
      role: payload.role,
      sessionId: payload.sid,
    };
  }
}
