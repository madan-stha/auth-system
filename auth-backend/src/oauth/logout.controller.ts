import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Query,
  Res,
  UseFilters,
} from '@nestjs/common';
import {
  ApiExcludeEndpoint,
  ApiOperation,
  ApiProduces,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Response } from 'express';
import { ApplicationsService } from '../applications/applications.service';
import { AccessTokenService } from '../keys/access-token.service';
import { AppSessionsService } from './app-sessions.service';
import { withParams } from './authorize-request';
import { Params } from './client-authenticator';
import { HostedPageFilter } from './hosted-page.filter';
import { sendNoticePage } from './hosted-pages';
import { OAuthError, singleParam } from './oauth-error';

/**
 * Logout through the browser (OpenID Connect RP-Initiated Logout). The ID
 * token shows which session to end; it is signed, so another site can't
 * make one up to log somebody out.
 */
@ApiTags('oauth')
@UseFilters(HostedPageFilter)
@Controller('oauth/logout')
export class LogoutController {
  constructor(
    private readonly accessTokens: AccessTokenService,
    private readonly applications: ApplicationsService,
    private readonly sessions: AppSessionsService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Log the user out through the browser',
    description:
      'Open in the browser, not with fetch. Ends the session, then sends ' +
      'the user to `post_logout_redirect_uri` or shows a confirmation.',
  })
  @ApiQuery({
    name: 'id_token_hint',
    description: 'An ID token of the session, even an expired one',
  })
  @ApiQuery({ name: 'client_id', required: false })
  @ApiQuery({
    name: 'post_logout_redirect_uri',
    required: false,
    description: "One of the app's registered postLogoutRedirectUrls",
  })
  @ApiQuery({ name: 'state', required: false, description: 'Returned as sent' })
  @ApiProduces('text/html')
  @ApiResponse({ status: 200, description: 'The user is logged out' })
  @ApiResponse({ status: 303, description: 'Logged out, back to the app' })
  @ApiResponse({ status: 400, description: 'Unusable ID token or address' })
  async logout(@Query() params: Params, @Res() res: Response): Promise<void> {
    const idToken = singleParam(params, 'id_token_hint');
    const clientId = singleParam(params, 'client_id');
    const returnTo = singleParam(params, 'post_logout_redirect_uri');
    const state = singleParam(params, 'state');

    const claims = idToken && (await this.accessTokens.readIdToken(idToken));
    const app =
      claims && (await this.applications.findByClientId(claims.client_id));
    if (!app || (clientId && clientId !== app.clientId)) {
      throw new OAuthError(
        'invalid_request',
        'The app sent no valid id_token_hint, so we cannot tell who to log out.',
      );
    }

    await this.sessions.end(claims.sid);

    if (!returnTo) {
      sendNoticePage(
        res,
        200,
        'You are logged out',
        `You have been logged out of ${app.name}.`,
      );
    } else if (!app.postLogoutRedirectUrls.includes(returnTo)) {
      sendNoticePage(
        res,
        400,
        'You are logged out',
        `You have been logged out, but we can't send you back: the address is not registered for ${app.name}.`,
      );
    } else {
      res
        .setHeader('Cache-Control', 'no-store')
        .redirect(303, state ? withParams(returnTo, { state }) : returnTo);
    }
  }

  /** The standard allows a form too, which keeps the token out of the URL. */
  @Post()
  @HttpCode(200)
  @ApiExcludeEndpoint()
  logoutByForm(
    @Body() body: Params | undefined,
    @Res() res: Response,
  ): Promise<void> {
    return this.logout(body ?? {}, res);
  }
}
