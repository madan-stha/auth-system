import {
  Controller,
  Get,
  Header,
  HttpCode,
  Post,
  Req,
  Res,
  UseFilters,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiExcludeEndpoint,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Request, Response } from 'express';
import { AccessTokenService } from '../keys/access-token.service';
import { AppSessionsService } from './app-sessions.service';
import { ClientAuthenticator } from './client-authenticator';
import { OAuthErrorFilter } from './oauth-error';
import { hasScope, userClaims } from './scopes';

class UserInfoDto {
  @ApiProperty({ format: 'uuid', description: "The user's id in your app" })
  sub: string;

  @ApiPropertyOptional({ description: 'With the email scope' })
  email?: string;

  @ApiPropertyOptional({ description: 'With the email scope' })
  email_verified?: boolean;

  @ApiPropertyOptional({ description: 'With the profile scope, if set' })
  name?: string;
}

/** Details of the user an access token belongs to (OpenID Connect). */
@ApiTags('oauth')
@UseFilters(OAuthErrorFilter)
@Controller('oauth/userinfo')
export class UserInfoController {
  constructor(
    private readonly accessTokens: AccessTokenService,
    private readonly sessions: AppSessionsService,
    private readonly clients: ClientAuthenticator,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiBearerAuth('app-access-token')
  @ApiOperation({
    summary: 'Details of the logged-in app user',
    description:
      "Needs an app user's access token with the `openid` scope. Stops " +
      'working as soon as the session ends.',
  })
  @ApiResponse({ status: 200, type: UserInfoDto })
  @ApiResponse({ status: 401, description: 'Invalid token or ended session' })
  @ApiResponse({ status: 403, description: 'The openid scope is missing' })
  async userInfo(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<UserInfoDto | { error: string }> {
    const refuse = (status: number, error: string) => {
      res
        .status(status)
        .setHeader('WWW-Authenticate', `Bearer error="${error}"`);
      return { error };
    };

    const [, token] =
      /^Bearer ([\w.~+/=-]+)$/i.exec(req.get('authorization') ?? '') ?? [];
    const claims = token && (await this.accessTokens.verifyForApp(token));
    const session =
      claims && (await this.sessions.findActive(claims.sid, claims.client_id));
    if (!session) return refuse(401, 'invalid_token');
    this.clients.assertOriginAllowed(req, session.user.application);
    if (!hasScope(session.scope, 'openid')) {
      return refuse(403, 'insufficient_scope');
    }
    return {
      sub: session.user.publicId,
      ...userClaims(session.user, session.scope),
    };
  }

  /** The standard requires POST to work as well. */
  @Post()
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiExcludeEndpoint()
  userInfoByPost(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.userInfo(req, res);
  }
}
