import { createHash } from 'crypto';
import { Response } from 'express';
import { AuthorizeRequest } from './authorize-request';

const STYLE = `
:root{color-scheme:light dark;--bg:#f4f5f7;--card:#fff;--text:#1c2024;--muted:#5b6470;--line:#c9ced6;--accent:#3949ab;--on-accent:#fff;--error:#b3261e}
@media(prefers-color-scheme:dark){:root{--bg:#121417;--card:#1c1f24;--text:#eceef1;--muted:#a5adb8;--line:#454c57;--accent:#9fa8ff;--on-accent:#14172e;--error:#ffb4ab}}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:16px;background:var(--bg);color:var(--text);font:16px/1.5 system-ui,sans-serif}
main{width:100%;max-width:400px;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:32px 24px}
h1{margin:0 0 4px;font-size:24px;line-height:1.25}
p{margin:0 0 20px;color:var(--muted);overflow-wrap:anywhere}
label{display:block;margin:16px 0 4px;font-weight:500}
input{width:100%;padding:10px 12px;font:inherit;color:inherit;background:transparent;border:1px solid var(--line);border-radius:8px}
small{display:block;margin-top:4px;color:var(--muted)}
button{width:100%;margin:24px 0 20px;padding:12px;font:inherit;font-weight:600;color:var(--on-accent);background:var(--accent);border:0;border-radius:8px;cursor:pointer}
input:focus-visible,button:focus-visible,a:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
a{color:var(--accent)}
.error{margin:16px 0 0;color:var(--error)}
.switch{margin:0;text-align:center}
.notice{margin:8px 0 0}
`;

// No scripts, no frames, and only this exact stylesheet. form-action is left
// out on purpose: browsers also apply it to redirects after a form is sent,
// which would block the way back to the app.
const CSP = [
  "default-src 'none'",
  `style-src 'sha256-${createHash('sha256').update(STYLE).digest('base64')}'`,
  "base-uri 'none'",
  "frame-ancestors 'none'",
].join('; ');

const ENTITIES = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (char) => ENTITIES[char]);

function sendPage(
  res: Response,
  status: number,
  title: string,
  body: string,
): void {
  res
    .status(status)
    .setHeader('Content-Security-Policy', CSP)
    .setHeader('X-Frame-Options', 'DENY')
    .setHeader('Cache-Control', 'no-store')
    .type('html')
    .send(
      `<!doctype html><html lang="en"><head><meta charset="utf-8">` +
        `<meta name="viewport" content="width=device-width,initial-scale=1">` +
        `<title>${escapeHtml(title)}</title><style>${STYLE}</style></head>` +
        `<body><main>${body}</main></body></html>`,
    );
}

/** What the user already typed, and why the form is shown again. */
export interface FormState {
  csrfToken: string;
  error?: string;
  email?: string;
  name?: string;
  status?: number;
}

/** The login or sign-up form. It posts back to its own address. */
export function sendLoginPage(
  res: Response,
  request: AuthorizeRequest,
  form: FormState,
): void {
  const { signUp, params } = request;
  const appName = escapeHtml(request.app.name);
  const link = (create: boolean) =>
    escapeHtml(
      `?${new URLSearchParams({ ...params, ...(create && { prompt: 'create' }) })}`,
    );
  const value = (text?: string) => escapeHtml(text ?? '');
  const title = signUp ? 'Create your account' : 'Log in';

  sendPage(
    res,
    form.status ?? 200,
    `${title} – ${request.app.name}`,
    `<h1>${title}</h1><p>to continue to ${appName}</p>` +
      `<form method="post" action="${link(signUp)}">` +
      `<input type="hidden" name="csrf" value="${value(form.csrfToken)}">` +
      (form.error
        ? `<p class="error" role="alert">${escapeHtml(form.error)}</p>`
        : '') +
      (signUp
        ? `<label for="name">Name (optional)</label><input id="name" name="name" autocomplete="name" maxlength="100" value="${value(form.name)}">`
        : '') +
      `<label for="email">Email</label><input id="email" name="email" type="email" autocomplete="username" required maxlength="254" value="${value(form.email)}">` +
      `<label for="password">Password</label><input id="password" name="password" type="password" required maxlength="72" ` +
      (signUp
        ? `autocomplete="new-password" minlength="8" aria-describedby="rules"><small id="rules">At least 8 characters, with upper and lower case letters and a number</small>`
        : `autocomplete="current-password">`) +
      `<button type="submit">${signUp ? 'Create account' : 'Log in'}</button></form>` +
      `<p class="switch">${
        signUp
          ? `Already have an account? <a href="${link(false)}">Log in</a>`
          : `New here? <a href="${link(true)}">Create an account</a>`
      }</p>`,
  );
}

/** A short message instead of a form. */
export function sendNoticePage(
  res: Response,
  status: number,
  title: string,
  message: string,
): void {
  sendPage(
    res,
    status,
    title,
    `<h1>${escapeHtml(title)}</h1>` +
      `<p class="notice"${status >= 400 ? ' role="alert"' : ''}>${escapeHtml(message)}</p>`,
  );
}
