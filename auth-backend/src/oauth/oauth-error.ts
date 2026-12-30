import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Response } from 'express';

export type OAuthErrorCode =
  | 'invalid_request'
  | 'invalid_client'
  | 'invalid_grant'
  | 'unsupported_grant_type'
  | 'unsupported_response_type'
  | 'login_required';

/** An error in the format OAuth libraries expect (RFC 6749, section 5.2). */
export class OAuthError extends HttpException {
  constructor(
    readonly code: OAuthErrorCode,
    readonly description: string,
  ) {
    super(
      description,
      code === 'invalid_client'
        ? HttpStatus.UNAUTHORIZED
        : HttpStatus.BAD_REQUEST,
    );
  }
}

/** Used only on the token endpoint; the rest of the API keeps its own format. */
@Catch(OAuthError)
export class OAuthErrorFilter implements ExceptionFilter {
  catch(error: OAuthError, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    if (error.code === 'invalid_client') {
      res.setHeader('WWW-Authenticate', 'Basic realm="oauth"');
    }
    res
      .status(error.getStatus())
      .json({ error: error.code, error_description: error.description });
  }
}

/** Reads a parameter that may be sent once; repeating it is an error. */
export function singleParam(
  source: Record<string, unknown> | undefined,
  name: string,
): string | undefined {
  const value = source?.[name];
  if (value === undefined || value === '') return undefined;
  if (typeof value !== 'string') {
    throw new OAuthError('invalid_request', `${name} must be sent once`);
  }
  return value;
}
