import {
  Body,
  Controller,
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
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Request } from 'express';
import { AppSessionsService } from './app-sessions.service';
import { ClientAuthenticator, Params } from './client-authenticator';
import { OAuthError, OAuthErrorFilter, singleParam } from './oauth-error';

class RevokeRequestDto {
  @ApiProperty({ description: 'A refresh token of the session to end' })
  token: string;
}

/** Logs a user out of an app (RFC 7009). Called by the app's backend. */
@ApiTags('oauth')
@UseFilters(OAuthErrorFilter)
@Controller('oauth/revoke')
export class RevokeController {
  constructor(
    private readonly clients: ClientAuthenticator,
    private readonly sessions: AppSessionsService,
  ) {}

  @Post()
  @HttpCode(200)
  @ApiBasicAuth('client')
  @ApiConsumes('application/x-www-form-urlencoded')
  @ApiOperation({
    summary: "End a user's session in your app",
    description:
      'Also answers 200 for an unknown token: either way it no longer works.',
  })
  @ApiBody({ type: RevokeRequestDto })
  @ApiResponse({ status: 200, description: 'The session is over' })
  @ApiResponse({ status: 401, description: 'Wrong client id or secret' })
  async revoke(
    @Req() req: Request,
    @Body() body: Params | undefined,
  ): Promise<void> {
    const app = await this.clients.authenticate(req, body);
    const token = singleParam(body, 'token');
    if (!token) throw new OAuthError('invalid_request', 'token is required');
    await this.sessions.endByToken(app, token);
  }
}
