import { buildMessage, ValidateBy, ValidationOptions } from 'class-validator';
import { isRedirectUrl } from './redirect-url.validator';

/**
 * True for a website address exactly as browsers send it in the Origin
 * header: scheme, host and optional port, with no path or trailing slash.
 */
export function isOrigin(value: unknown): boolean {
  return isRedirectUrl(value) && new URL(value as string).origin === value;
}

export const IsOrigin = (options?: ValidationOptions) =>
  ValidateBy(
    {
      name: 'isOrigin',
      validator: {
        validate: isOrigin,
        defaultMessage: buildMessage(
          (each) =>
            `${each}$property must be an address such as https://myshop.example (http is allowed for localhost), without a path or trailing slash`,
          options,
        ),
      },
    },
    options,
  );
