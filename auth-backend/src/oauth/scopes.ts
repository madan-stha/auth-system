import { AppUser } from '../app-users/app-user.entity';

/** What an app may ask for. `offline_access` is allowed but not needed. */
export const SCOPES = ['openid', 'email', 'profile', 'offline_access'];

/** Keeps the supported scopes; others are ignored (RFC 6749, section 3.3). */
export function grantScopes(requested: string | undefined): string {
  const wanted = new Set(requested?.split(' '));
  return SCOPES.filter((scope) => wanted.has(scope)).join(' ');
}

export const hasScope = (granted: string, scope: string) =>
  granted.split(' ').includes(scope);

/** The user details an app may see with the scopes it was granted. */
export function userClaims(user: AppUser, scope: string) {
  return {
    ...(hasScope(scope, 'email') && {
      email: user.email,
      // Until email verification exists, no address is known to be real
      email_verified: false,
    }),
    ...(hasScope(scope, 'profile') && user.name && { name: user.name }),
  };
}
