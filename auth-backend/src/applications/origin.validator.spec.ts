import { isOrigin } from './origin.validator';

describe('isOrigin', () => {
  it.each([
    'https://myshop.example',
    'https://myshop.example:8443',
    'http://localhost:4000',
  ])('accepts %s', (origin) => {
    expect(isOrigin(origin)).toBe(true);
  });

  it.each([
    'https://myshop.example/',
    'https://myshop.example/app',
    'https://myshop.example?x=1',
    'https://MyShop.example',
    'https://myshop.example:443',
    'http://myshop.example',
    'https://*.myshop.example',
    '*',
    'null',
    '',
    undefined,
  ])('rejects %s', (origin) => {
    expect(isOrigin(origin)).toBe(false);
  });
});
