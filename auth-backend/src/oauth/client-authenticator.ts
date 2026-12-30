import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import { Application } from '../applications/application.entity';
import { ApplicationsService } from '../applications/applications.service';
import { OAuthError, singleParam } from './oauth-error';

export type Params = Record<string, unknown>;

/** Identifies the app that calls the token or revocation endpoint. */
@Injectable()
export class ClientAuthenticator {
  private readonly ownOrigin: string;

  constructor(
    private readonly applications: ApplicationsService,
    config: ConfigService,
  ) {
    this.ownOrigin = new URL(config.getOrThrow<string>('ISSUER_URL')).origin;
  }

  /**
   * An app with a secret proves its identity with HTTP Basic or with body
   * parameters. A public app only says who it is; its codes are protected by
   * PKCE and its refresh tokens by working once.
   */
  async authenticate(
    req: Request,
    body: Params | undefined,
  ): Promise<Application> {
    if (!req.is('application/x-www-form-urlencoded')) {
      throw new OAuthError(
        'invalid_request',
        'The body must be application/x-www-form-urlencoded',
      );
    }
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

    const app = await this.findApp(clientId, secret);
    if (!app) {
      throw new OAuthError('invalid_client', 'Wrong client id or secret');
    }
    this.assertOriginAllowed(req, app);
    return app;
  }

  /**
   * Browsers name the calling website in the Origin header and scripts can't
   * change it. Servers and mobile apps don't send one.
   */
  assertOriginAllowed(req: Request, app: Application): void {
    const origin = req.get('origin');
    if (
      origin !== undefined &&
      origin !== this.ownOrigin && // Swagger UI
      !app.allowedOrigins.includes(origin)
    ) {
      throw new OAuthError(
        'invalid_request',
        "This website is not in the app's allowed origins",
      );
    }
  }

  private async findApp(
    clientId: string | undefined,
    secret: string | undefined,
  ): Promise<Application | null> {
    if (!clientId) return null;
    if (secret) return this.applications.authenticate(clientId, secret);
    const app = await this.applications.findByClientId(clientId);
    return app?.type === 'public' ? app : null;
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
