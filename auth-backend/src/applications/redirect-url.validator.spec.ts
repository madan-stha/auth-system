import { isRedirectUrl } from './redirect-url.validator';

describe('isRedirectUrl', () => {
  it.each([
    'https://myshop.example/callback',
    'https://myshop.example:8443/callback?source=login',
    'http://localhost:4000/callback',
    'http://127.0.0.1/callback',
    'http://[::1]:3000/callback',
  ])('accepts %s', (url) => {
    expect(isRedirectUrl(url)).toBe(true);
  });

  it.each([
    ['plain http', 'http://myshop.example/callback'],
    ['a host that only starts with localhost', 'http://localhost.evil.example'],
    ['localhost as a username', 'http://localhost@evil.example/'],
    ['embedded credentials', 'https://user:pass@myshop.example/'],
    ['a fragment', 'https://myshop.example/#token'],
    ['an empty fragment', 'https://myshop.example/#'],
    ['a wildcard', 'https://*.myshop.example/callback'],
    ['a script URL', 'javascript:alert(1)'],
    ['a custom scheme', 'myshop://callback'],
    ['a relative URL', '/callback'],
    ['missing slashes', 'https:myshop.example'],
    ['a backslash', 'https://myshop.example\\@evil.example'],
    ['whitespace', ' https://myshop.example/callback'],
    ['a newline', 'https://myshop.example/\ncallback'],
    ['a missing host', 'https:///callback'],
    ['a non-string', 42],
  ])('rejects %s', (_case, url) => {
    expect(isRedirectUrl(url)).toBe(false);
  });
});
