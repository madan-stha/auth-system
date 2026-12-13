import {
  Controller,
  Post,
  Get,
  Delete,
  Body,
  Param,
  ParseUUIDPipe,
  Res,
  Req,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AuthService, ClientInfo, REFRESH_COOKIE } from './auth.service';
import { Request, Response } from 'express';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { LoginDto } from './dto/login.dto';
import {
  AccessTokenResponseDto,
  LoginResponseDto,
  LogoutAllResponseDto,
  MessageResponseDto,
  SessionDto,
} from './dto/auth-responses.dto';
import { AuthUser, CurrentUser } from './auth-user';
import { AuthRateLimit } from '../common/rate-limit/rate-limit.module';
import { ErrorResponseDto } from '../common/dto/error-response.dto';

/** Browser and IP of the request, recorded on the session. */
function clientInfo(req: Request): ClientInfo {
  return { userAgent: req.get('user-agent') ?? null, ip: req.ip ?? null };
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @AuthRateLimit()
  @Post('login')
  @ApiOperation({
    summary: 'Log in',
    description: `Starts a new session. Returns an access token and sets the refresh token in the httpOnly \`${REFRESH_COOKIE}\` cookie.`,
  })
  @ApiCreatedResponse({ type: LoginResponseDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiUnauthorizedResponse({
    type: ErrorResponseDto,
    description: 'Wrong email or password',
  })
  @ApiTooManyRequestsResponse({ type: ErrorResponseDto })
  async login(
    @Body() body: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const user = await this.authService.validateUser(body.email, body.password);
    return this.authService.login(user, res, clientInfo(req));
  }

  @Post('refresh')
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Refresh the access token',
    description:
      'Rotates the refresh token cookie and returns a new access token. ' +
      'Replaying an already-rotated refresh token revokes the whole session.',
  })
  @ApiCreatedResponse({ type: AccessTokenResponseDto })
  @ApiUnauthorizedResponse({
    type: ErrorResponseDto,
    description: 'Missing, expired, revoked or reused refresh token',
  })
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const refreshToken = req.cookies?.[REFRESH_COOKIE];
    return this.authService.refreshTokens(refreshToken, res, clientInfo(req));
  }

  /** Logs out the current session (this device). */
  @UseGuards(JwtAuthGuard)
  @Post('logout')
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Log out of this device' })
  @ApiCreatedResponse({ type: MessageResponseDto })
  @ApiUnauthorizedResponse({ type: ErrorResponseDto })
  async logout(
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.authService.logout(user.id, user.sessionId, res);
  }

  /** Logs out every session of the user, on every device. */
  @UseGuards(JwtAuthGuard)
  @Post('logout-all')
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Log out of every device' })
  @ApiCreatedResponse({ type: LogoutAllResponseDto })
  @ApiUnauthorizedResponse({ type: ErrorResponseDto })
  async logoutAll(
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.authService.logoutAll(user.id, res);
  }

  /** The user's active sessions; `current` marks this device. */
  @UseGuards(JwtAuthGuard)
  @Get('sessions')
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'List active sessions' })
  @ApiOkResponse({ type: SessionDto, isArray: true })
  @ApiUnauthorizedResponse({ type: ErrorResponseDto })
  async sessions(@CurrentUser() user: AuthUser) {
    return this.authService.listSessions(user.id, user.sessionId);
  }

  /** Revokes one session, e.g. a lost phone. */
  @UseGuards(JwtAuthGuard)
  @Delete('sessions/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Revoke one session (e.g. a lost phone)' })
  @ApiNoContentResponse({ description: 'Session revoked' })
  @ApiBadRequestResponse({ type: ErrorResponseDto, description: 'Not a UUID' })
  @ApiUnauthorizedResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  async revokeSession(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.authService.revokeSession(user.id, id);
    if (id === user.sessionId) this.authService.clearRefreshCookie(res);
  }
}
