import { Application } from '../applications/application.entity';
import { OAuthError, singleParam } from './oauth-error';
import { grantScopes } from './scopes';

/** A login request whose app and return address have been checked. */
export interface AuthorizeRequest {
  app: Application;
  redirectUri: string;
  state?: string;
  codeChallenge: string;
  /** Granted scopes, separated by spaces. */
  scope: string;
  nonce?: string;
  /** Show the sign-up form instead of the login form. */
  signUp: boolean;
  /** The checked parameters, to carry through the login form. */
  params: Record<string, string>;
}

/** A problem that may be reported to the app by sending the user back. */
export class RedirectableError extends Error {
  constructor(
    readonly redirectUri: string,
    readonly state: string | undefined,
    readonly cause: OAuthError,
  ) {
    super(cause.description);
  }
}

/** Adds parameters to a registered URL without changing the rest of it. */
export function withParams(
  url: string,
  params: Record<string, string | undefined>,
): string {
  const query = new URLSearchParams(
    Object.entries(params).filter(([, value]) => value !== undefined),
  );
  return `${url}${url.includes('?') ? '&' : '?'}${query}`;
}

/**
 * Checks the parameters of an authorization request.
 *
 * Until the app and its redirect URL are known to be genuine, errors are
 * shown to the user (OAuthError). Redirecting would make this server an
 * open redirect. After that, they are reported to the app
 * (RedirectableError).
 */
export async function parseAuthorizeRequest(
  query: Record<string, unknown>,
  findApp: (clientId: string) => Promise<Application | null>,
): Promise<AuthorizeRequest> {
  const clientId = singleParam(query, 'client_id');
  const app = clientId ? await findApp(clientId) : null;
  if (!app) {
    throw new OAuthError(
      'invalid_request',
      'This app is not registered. The client_id is missing or wrong.',
    );
  }
  const redirectUri = singleParam(query, 'redirect_uri');
  if (!redirectUri || !app.redirectUrls.includes(redirectUri)) {
    throw new OAuthError(
      'invalid_request',
      "The redirect_uri is missing or doesn't match one registered for this app.",
    );
  }

  let state: string | undefined;
  try {
    state = singleParam(query, 'state');
    if (singleParam(query, 'response_type') !== 'code') {
      throw new OAuthError(
        'unsupported_response_type',
        'response_type must be code',
      );
    }
    const codeChallenge = singleParam(query, 'code_challenge');
    if (!codeChallenge || !/^[\w-]{43}$/.test(codeChallenge)) {
      throw new OAuthError(
        'invalid_request',
        'code_challenge is required (PKCE)',
      );
    }
    if (singleParam(query, 'code_challenge_method') !== 'S256') {
      throw new OAuthError(
        'invalid_request',
        'code_challenge_method must be S256',
      );
    }
    const scope = grantScopes(singleParam(query, 'scope'));
    const nonce = singleParam(query, 'nonce');
    if (nonce && nonce.length > 512) {
      throw new OAuthError('invalid_request', 'nonce is too long');
    }
    const prompt = singleParam(query, 'prompt')?.split(' ') ?? [];
    if (prompt.includes('none')) {
      // There is no shared login session yet, so the user must always act
      throw new OAuthError('login_required', 'The user has to log in');
    }

    return {
      app,
      redirectUri,
      state,
      codeChallenge,
      scope,
      nonce,
      signUp: prompt.includes('create'),
      params: {
        response_type: 'code',
        client_id: app.clientId,
        redirect_uri: redirectUri,
        code_challenge: codeChallenge,
        code_challenge_method: 'S256',
        ...(state !== undefined && { state }),
        ...(scope && { scope }),
        ...(nonce !== undefined && { nonce }),
      },
    };
  } catch (err) {
    if (err instanceof OAuthError) {
      throw new RedirectableError(redirectUri, state, err);
    }
    throw err;
  }
}
