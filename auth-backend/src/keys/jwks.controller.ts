import { Controller, Get, Header } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  JWKS_MAX_AGE_SECONDS,
  SigningKeysService,
} from './signing-keys.service';

@ApiTags('keys')
@Controller('.well-known')
export class JwksController {
  constructor(private readonly signingKeys: SigningKeysService) {}

  @Get('jwks.json')
  @Header('Cache-Control', `public, max-age=${JWKS_MAX_AGE_SECONDS}`)
  @ApiOperation({
    summary: 'Public keys that verify access tokens',
    description:
      'JSON Web Key Set (RFC 7517). Pick the key whose `kid` matches the ' +
      'token header, and check the `iss` and `aud` claims too.',
  })
  @ApiOkResponse({
    schema: {
      type: 'object',
      properties: {
        keys: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              kty: { type: 'string', example: 'RSA' },
              n: { type: 'string' },
              e: { type: 'string', example: 'AQAB' },
              kid: { type: 'string', format: 'uuid' },
              use: { type: 'string', example: 'sig' },
              alg: { type: 'string', example: 'RS256' },
            },
          },
        },
      },
    },
  })
  jwks() {
    return this.signingKeys.jwks();
  }
}
