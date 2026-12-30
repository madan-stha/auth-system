import { Injectable } from '@nestjs/common';
import { Request } from 'express';
import { Application } from '../applications/application.entity';
import { ApplicationsService } from '../applications/applications.service';
import { OAuthError, singleParam } from './oauth-error';

export type Params = Record<string, unknown>;

/** Identifies the app that calls a server-to-server OAuth endpoint. */
@Injectable()
export class ClientAuthenticator {
  constructor(private readonly applications: ApplicationsService) {}

  /** The app proves its identity with HTTP Basic or with body parameters. */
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
