import { buildMessage, ValidateBy, ValidationOptions } from 'class-validator';

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

/**
 * True if users may safely be sent back to this URL with a login code.
 *
 * Login codes travel in the URL, so it must use HTTPS (plain HTTP is allowed
 * only for local development). Redirects are compared as exact strings, so
 * wildcards, fragments and embedded credentials are refused, as is anything
 * browsers would quietly rewrite (spaces, control characters, backslashes).
 */
export function isRedirectUrl(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  if (!/^https?:\/\/[^/]/i.test(value)) return false;
  if (/[\s\\*#\p{Cc}]/u.test(value)) return false;

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.username || url.password) return false;
  return url.protocol === 'https:' || LOCAL_HOSTS.includes(url.hostname);
}

export const IsRedirectUrl = (options?: ValidationOptions) =>
  ValidateBy(
    {
      name: 'isRedirectUrl',
      validator: {
        validate: isRedirectUrl,
        defaultMessage: buildMessage(
          (each) =>
            `${each}$property must be an https URL (http is allowed for localhost) without wildcards, fragments or credentials`,
          options,
        ),
      },
    },
    options,
  );
