import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request, Response } from 'express';
import { RedirectableError, withParams } from './authorize-request';
import { sendNoticePage } from './hosted-pages';

/** People see these responses in a browser, so errors are pages, not JSON. */
@Catch()
export class HostedPageFilter implements ExceptionFilter {
  private readonly logger = new Logger(HostedPageFilter.name);

  constructor(private readonly config: ConfigService) {}

  catch(err: unknown, host: ArgumentsHost): void {
    const req = host.switchToHttp().getRequest<Request>();
    const res = host.switchToHttp().getResponse<Response>();

    if (err instanceof RedirectableError) {
      res.setHeader('Cache-Control', 'no-store').redirect(
        303,
        withParams(err.redirectUri, {
          error: err.cause.code,
          error_description: err.cause.description,
          state: err.state,
          iss: this.config.getOrThrow<string>('ISSUER_URL'),
        }),
      );
      return;
    }

    const status = err instanceof HttpException ? err.getStatus() : 500;
    if (status >= 500) {
      this.logger.error(
        'Hosted page failed',
        err instanceof Error ? err.stack : String(err),
      );
    }
    sendNoticePage(
      res,
      status,
      req.path.endsWith('/logout') ? "Can't log out" : "Can't log in",
      status === 429
        ? 'Too many attempts. Wait a minute, then try again.'
        : `${
            status < 500 && err instanceof Error
              ? err.message
              : 'Something went wrong on our side.'
          } Go back to the app and try again.`,
    );
  }
}
