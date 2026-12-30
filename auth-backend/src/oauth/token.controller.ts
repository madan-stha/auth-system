import {
  Body,
  Controller,
  Header,
  HttpCode,
  Post,
  Req,
  UseFilters,
} from '@nestjs/common';
import {
  ApiBasicAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Request } from 'express';
import { Application } from '../applications/application.entity';
import { AccessTokenService } from '../keys/access-token.service';
import { ActiveSession, AppSessionsService } from './app-sessions.service';
import { AuthorizationCodesService } from './authorization-codes.service';
import { ClientAuthenticator, Params } from './client-authenticator';
import { OAuthError, OAuthErrorFilter, singleParam } from './oauth-error';
import { hasScope, userClaims } from './scopes';

class TokenRequestDto {
  @ApiProperty({ enum: ['authorization_code', 'refresh_token'] })
  grant_type: string;

  @ApiPropertyOptional({ description: 'The one-time code from the redirect' })
  code?: string;

  @ApiPropertyOptional({
    description: 'With a code: the same redirect_uri as in the login request',
  })
  redirect_uri?: string;

  @ApiPropertyOptional({
    description: 'With a code: the PKCE secret behind code_challenge',
  })
  code_verifier?: string;

  @ApiPropertyOptional({ description: 'The latest refresh token' })
  refresh_token?: string;

  @ApiPropertyOptional({ description: 'If HTTP Basic is not used' })
  client_id?: string;

  @ApiPropertyOptional({ description: 'If HTTP Basic is not used' })
  client_secret?: string;
}

class TokenResponseDto {
  @ApiProperty({ description: 'RS256 JWT; its `aud` is the client id' })
  access_token: string;

  @ApiProperty({ example: 'Bearer' })
  token_type: string;

  @ApiProperty({ example: 900, description: 'Lifetime in seconds' })
  expires_in: number;

  @ApiProperty({
    description: 'Works once: every refresh returns a new one to store',
  })
  refresh_token: string;

  @ApiPropertyOptional({ example: 'openid email profile' })
  scope?: string;

  @ApiPropertyOptional({
    description: 'With the openid scope: a signed statement of who logged in',
  })
  id_token?: string;
}

class OAuthErrorDto {
  @ApiProperty({ example: 'invalid_grant' })
  error: string;

  @ApiProperty()
  error_description: string;
}

/** Exchanges a code or refresh token for tokens. Called by the app's backend. */
@ApiTags('oauth')
@UseFilters(OAuthErrorFilter)
@Controller('oauth/token')
export class TokenController {
  constructor(
    private readonly clients: ClientAuthenticator,
    private readonly sessions: AppSessionsService,
    private readonly codes: AuthorizationCodesService,
    private readonly accessTokens: AccessTokenService,
  ) {}

  @Post()
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiBasicAuth('client')
  @ApiConsumes('application/x-www-form-urlencoded')
  @ApiOperation({ summary: 'Exchange a login code or refresh token' })
  @ApiBody({ type: TokenRequestDto })
  @ApiResponse({ status: 200, type: TokenResponseDto })
  @ApiResponse({ status: 400, type: OAuthErrorDto })
  @ApiResponse({ status: 401, type: OAuthErrorDto })
  async token(
    @Req() req: Request,
    @Body() body: Params | undefined,
  ): Promise<TokenResponseDto> {
    const app = await this.clients.authenticate(req, body);
    const required = (name: string) => {
      const value = singleParam(body, name);
      if (!value) {
        throw new OAuthError('invalid_request', `${name} is required`);
      }
      return value;
    };

    switch (required('grant_type')) {
      case 'authorization_code':
        return this.redeemCode(app, required);
      case 'refresh_token':
        return this.respond(
          app,
          await this.sessions.refresh(app, required('refresh_token')),
        );
      default:
        throw new OAuthError(
          'unsupported_grant_type',
          'grant_type must be authorization_code or refresh_token',
        );
    }
  }

  private async redeemCode(
    app: Application,
    required: (name: string) => string,
  ): Promise<TokenResponseDto> {
    const code = required('code');
    const redirectUri = required('redirect_uri');
    const verifier = required('code_verifier');
    if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) {
      throw new OAuthError(
        'invalid_request',
        'code_verifier must be 43 to 128 unreserved characters',
      );
    }

    const login = await this.codes.redeem(app, code, redirectUri, verifier);
    return this.respond(app, await this.sessions.start(login), login.nonce);
  }

  private async respond(
    app: Application,
    { user, sessionId, scope, startedAt, refreshToken }: ActiveSession,
    nonce: string | null = null,
  ): Promise<TokenResponseDto> {
    const sub = user.publicId;
    return {
      access_token: await this.accessTokens.sign(
        {
          sub,
          client_id: app.clientId,
          sid: sessionId,
          ...(scope && { scope }),
        },
        app.clientId,
      ),
      token_type: 'Bearer',
      expires_in: this.accessTokens.expiresIn,
      refresh_token: refreshToken,
      ...(scope && { scope }),
      ...(hasScope(scope, 'openid') && {
        id_token: await this.accessTokens.signIdToken(
          {
            sub,
            sid: sessionId,
            auth_time: Math.floor(startedAt.getTime() / 1000),
            ...(nonce !== null && { nonce }),
            ...userClaims(user, scope),
          },
          app.clientId,
        ),
      }),
    };
  }
}
