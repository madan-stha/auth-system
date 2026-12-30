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
import { ApplicationsService } from '../applications/applications.service';
import { AccessTokenService } from '../keys/access-token.service';
import { AuthorizationCodesService } from './authorization-codes.service';
import { OAuthError, OAuthErrorFilter, singleParam } from './oauth-error';

type Params = Record<string, unknown>;

class TokenRequestDto {
  @ApiProperty({ enum: ['authorization_code'] })
  grant_type: string;

  @ApiProperty({ description: 'The one-time code from the redirect' })
  code: string;

  @ApiProperty({ description: 'The same redirect_uri as in the login request' })
  redirect_uri: string;

  @ApiProperty({ description: 'The PKCE secret behind code_challenge' })
  code_verifier: string;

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
}

class OAuthErrorDto {
  @ApiProperty({ example: 'invalid_grant' })
  error: string;

  @ApiProperty()
  error_description: string;
}

/** Exchanges a one-time code for tokens. Called by the app's backend. */
@ApiTags('oauth')
@UseFilters(OAuthErrorFilter)
@Controller('oauth/token')
export class TokenController {
  constructor(
    private readonly applications: ApplicationsService,
    private readonly codes: AuthorizationCodesService,
    private readonly accessTokens: AccessTokenService,
  ) {}

  @Post()
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiBasicAuth('client')
  @ApiConsumes('application/x-www-form-urlencoded')
  @ApiOperation({ summary: 'Exchange a login code for an access token' })
  @ApiBody({ type: TokenRequestDto })
  @ApiResponse({ status: 200, type: TokenResponseDto })
  @ApiResponse({ status: 400, type: OAuthErrorDto })
  @ApiResponse({ status: 401, type: OAuthErrorDto })
  async token(
    @Req() req: Request,
    @Body() body: Params | undefined,
  ): Promise<TokenResponseDto> {
    if (!req.is('application/x-www-form-urlencoded')) {
      throw new OAuthError(
        'invalid_request',
        'The body must be application/x-www-form-urlencoded',
      );
    }
    const app = await this.authenticateApp(req, body);

    const grantType = singleParam(body, 'grant_type');
    if (!grantType) {
      throw new OAuthError('invalid_request', 'grant_type is required');
    }
    if (grantType !== 'authorization_code') {
      throw new OAuthError(
        'unsupported_grant_type',
        'grant_type must be authorization_code',
      );
    }

    const required = (name: string) => {
      const value = singleParam(body, name);
      if (!value) {
        throw new OAuthError('invalid_request', `${name} is required`);
      }
      return value;
    };
    const code = required('code');
    const redirectUri = required('redirect_uri');
    const verifier = required('code_verifier');
    if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) {
      throw new OAuthError(
        'invalid_request',
        'code_verifier must be 43 to 128 unreserved characters',
      );
    }

    const user = await this.codes.redeem(app, code, redirectUri, verifier);
    return {
      access_token: await this.accessTokens.sign(
        { sub: user.publicId, client_id: app.clientId },
        app.clientId,
      ),
      token_type: 'Bearer',
      expires_in: this.accessTokens.expiresIn,
    };
  }

  /** The app proves its identity with HTTP Basic or with body parameters. */
  private async authenticateApp(
    req: Request,
    body: Params | undefined,
  ): Promise<Application> {
    let clientId = singleParam(body, 'client_id');
    let secret = singleParam(body, 'client_secret');

    const header = req.get('authorization');
    if (header !== undefined) {
      const basic = this.parseBasic(header);
      if (secret || (clientId && clientId !== basic?.clientId)) {
        throw new OAuthError(
          'invalid_request',
          'Send the client credentials in one way only',
        );
      }
      clientId = basic?.clientId;
      secret = basic?.secret;
    }

    const app =
      clientId && secret
        ? await this.applications.authenticate(clientId, secret)
        : null;
    if (!app) {
      throw new OAuthError('invalid_client', 'Wrong client id or secret');
    }
    return app;
  }

  private parseBasic(header: string) {
    const [, encoded] = /^Basic ([A-Za-z0-9+/=]+)$/i.exec(header) ?? [];
    if (!encoded) return null;
    const text = Buffer.from(encoded, 'base64').toString('utf8');
    const colon = text.indexOf(':');
    if (colon < 0) return null;
    try {
      // Both parts are form-encoded first (RFC 6749, section 2.3.1)
      const decode = (part: string) =>
        decodeURIComponent(part.replace(/\+/g, ' '));
      return {
        clientId: decode(text.slice(0, colon)),
        secret: decode(text.slice(colon + 1)),
      };
    } catch {
      return null;
    }
  }
}
