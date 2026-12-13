import { ApiProperty } from '@nestjs/swagger';
import { ErrorResponseBody } from '../filters/all-exceptions.filter';

/** OpenAPI schema for the error shape produced by AllExceptionsFilter. */
export class ErrorResponseDto implements ErrorResponseBody {
  @ApiProperty({ example: 400 })
  statusCode: number;

  @ApiProperty({ example: 'Bad Request' })
  error: string;

  @ApiProperty({
    oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
    example: ['email must be a valid email address'],
    description: 'A message, or one message per invalid field',
  })
  message: string | string[];

  @ApiProperty({ example: '/auth/login' })
  path: string;

  @ApiProperty({ example: '2026-12-13T10:00:00.000Z' })
  timestamp: string;
}
