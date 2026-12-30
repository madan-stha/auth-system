import {
  Body,
  ConflictException,
  Controller,
  Get,
  Post,
  Query,
  Req,
  Res,
  UseFilters,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiExcludeEndpoint,
  ApiOperation,
  ApiProduces,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ClassConstructor, plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { randomBytes } from 'crypto';
import { Request, Response } from 'express';
import { AppUser } from '../app-users/app-user.entity';
import { AppUsersService } from '../app-users/app-users.service';
import { ApplicationsService } from '../applications/applications.service';
import { LoginDto } from '../auth/dto/login.dto';
import { AuthRateLimit } from '../common/rate-limit/rate-limit.module';
import { RegisterDto } from '../users/dto/register.dto';
import { AuthorizationCodesService } from './authorization-codes.service';
import {
  AuthorizeRequest,
  parseAuthorizeRequest,
  withParams,
} from './authorize-request';
import { HostedPageFilter } from './hosted-page.filter';
import { sendLoginPage } from './hosted-pages';

const CSRF_COOKIE = 'login_csrf';

type Params = Record<string, unknown>;

/** Validates a submitted form; returns the first problem as a sentence. */
async function checkForm<T extends object>(type: ClassConstructor<T>, body: T) {
  const form = plainToInstance(type, body);
  const [error] = await validate(form);
  const message = error && Object.values(error.constraints ?? {})[0];
  return {
    form,
    error: message && message[0].toUpperCase() + message.slice(1),
  };
}

/**
 * The hosted login page (OAuth 2.0 authorization code flow with PKCE).
 * An app sends its users here; after login they return to the app with a
 * one-time code. The app never sees the password.
 */
@ApiTags('oauth')
@UseFilters(HostedPageFilter)
@Controller('oauth/authorize')
export class AuthorizeController {
  constructor(
    private readonly applications: ApplicationsService,
    private readonly appUsers: AppUsersService,
    private readonly codes: AuthorizationCodesService,
    private readonly config: ConfigService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Hosted login page',
    description:
      'Open in the browser, not with fetch. After login the user returns to ' +
      '`redirect_uri` with `code`, `state` and `iss`.',
  })
  @ApiQuery({ name: 'response_type', enum: ['code'] })
  @ApiQuery({ name: 'client_id' })
  @ApiQuery({ name: 'redirect_uri', description: 'A registered redirect URL' })
  @ApiQuery({ name: 'code_challenge', description: 'PKCE challenge' })
  @ApiQuery({ name: 'code_challenge_method', enum: ['S256'] })
  @ApiQuery({ name: 'state', required: false, description: 'Returned as sent' })
  @ApiQuery({
    name: 'scope',
    required: false,
    description: 'openid, email, profile',
  })
  @ApiQuery({ name: 'nonce', required: false })
  @ApiQuery({ name: 'prompt', required: false, enum: ['create', 'none'] })
  @ApiProduces('text/html')
  @ApiResponse({ status: 200, description: 'The login or sign-up page' })
  @ApiResponse({ status: 303, description: 'Back to the app with an error' })
  @ApiResponse({ status: 400, description: 'Unknown app or redirect URL' })
  async show(
    @Query() query: Params,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const request = await this.parse(query);
    sendLoginPage(res, request, { csrfToken: this.csrfToken(req, res) });
  }

  @Post()
  @AuthRateLimit()
  @ApiExcludeEndpoint()
  async submit(
    @Query() query: Params,
    @Body() body: Params | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const request = await this.parse(query);
    const csrfToken = this.csrfToken(req, res);
    const text = (name: string) => {
      const value = body?.[name];
      return typeof value === 'string' ? value : undefined;
    };
    const retry = (status: number, error: string) =>
      sendLoginPage(res, request, {
        status,
        error,
        csrfToken,
        email: text('email'),
        name: text('name'),
      });

    if (
      text('csrf') === undefined ||
      text('csrf') !== req.cookies?.[CSRF_COOKIE]
    ) {
      return retry(403, 'This page has expired. Please try again.');
    }

    const input = {
      email: text('email'),
      password: text('password'),
      name: text('name'),
    };
    let user: AppUser | null;
    if (request.signUp) {
      const { form, error } = await checkForm(RegisterDto, input);
      if (error) return retry(400, error);
      try {
        user = await this.appUsers.register(
          request.app.id,
          form.email,
          form.password,
          form.name,
        );
      } catch (err) {
        if (err instanceof ConflictException) return retry(409, err.message);
        throw err;
      }
    } else {
      const { form, error } = await checkForm(LoginDto, {
        email: input.email,
        password: input.password,
      });
      user = error
        ? null
        : await this.appUsers.authenticate(
            request.app.id,
            form.email,
            form.password,
          );
      if (!user) return retry(401, 'Wrong email or password.');
    }

    await this.sendBack(req, res, request, user);
  }

  private parse(query: Params): Promise<AuthorizeRequest> {
    return parseAuthorizeRequest(query, (clientId) =>
      this.applications.findByClientId(clientId),
    );
  }

  private async sendBack(
    req: Request,
    res: Response,
    request: AuthorizeRequest,
    user: AppUser,
  ): Promise<void> {
    const code = await this.codes.issue(user, request, {
      userAgent: req.get('user-agent'),
      ip: req.ip,
    });
    res.setHeader('Cache-Control', 'no-store').redirect(
      303,
      withParams(request.redirectUri, {
        code,
        state: request.state,
        // Lets the app check which server answered (RFC 9207)
        iss: this.config.getOrThrow<string>('ISSUER_URL'),
      }),
    );
  }

  /**
   * The form must repeat a value from a cookie that other sites can neither
   * read nor send with their own form, so they can't submit it for the user.
   * An existing value is kept, so the form works in several tabs.
   */
  private csrfToken(req: Request, res: Response): string {
    const existing: unknown = req.cookies?.[CSRF_COOKIE];
    if (typeof existing === 'string' && /^[\w-]{43}$/.test(existing)) {
      return existing;
    }
    const token = randomBytes(32).toString('base64url');
    res.cookie(CSRF_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/oauth',
    });
    return token;
  }
}
