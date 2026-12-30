import { CorsOptionsDelegate } from '@nestjs/common/interfaces/external/cors-options.interface';
import { Request } from 'express';

/** Called by the websites of registered apps, not only by our own client. */
const APP_PATHS =
  /^\/(oauth\/(token|revoke|userinfo)|\.well-known\/[\w.-]+)\/?$/;

/**
 * Our own client may call the API with cookies. Other websites may only call
 * the endpoints made for apps, and never with cookies.
 *
 * A preflight request doesn't say which app it is for, so it can't be
 * checked against one app's list. Every site gets an answer there, and the
 * endpoints that need it check the site once the app is known
 * (see assertOriginAllowed).
 */
export function corsOptions(
  ownOrigins: string[],
): CorsOptionsDelegate<Request> {
  return (req, callback) => {
    callback(
      null,
      APP_PATHS.test(req.path)
        ? {
            origin: '*',
            methods: ['GET', 'POST'],
            allowedHeaders: ['Authorization', 'Content-Type'],
            exposedHeaders: ['WWW-Authenticate'],
            maxAge: 600,
          }
        : { origin: ownOrigins, credentials: true },
    );
  };
}
