import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Role } from '../roles/role.enum';
import { SessionView } from '../auth.service';

const JWT_EXAMPLE = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...';

export class AuthUserDto {
  @ApiProperty({ example: 1 })
  id: number;

  @ApiProperty({ example: 'jane@example.com' })
  email: string;

  @ApiPropertyOptional({ example: 'Jane Doe', nullable: true })
  name?: string;

  @ApiProperty({ enum: Role, example: Role.USER })
  role: Role;
}

export class AccessTokenResponseDto {
  @ApiProperty({
    example: JWT_EXAMPLE,
    description: 'Short-lived access token; send as `Authorization: Bearer`',
  })
  access_token: string;
}

export class LoginResponseDto extends AccessTokenResponseDto {
  @ApiProperty({ type: AuthUserDto })
  user: AuthUserDto;
}

export class MessageResponseDto {
  @ApiProperty({ example: 'Logged out' })
  message: string;
}

export class LogoutAllResponseDto extends MessageResponseDto {
  @ApiProperty({ example: 3 })
  revokedSessions: number;
}

export class SessionDto implements SessionView {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ description: 'True for the session making this request' })
  current: boolean;

  @ApiProperty()
  startedAt: Date;

  @ApiProperty()
  lastActiveAt: Date;

  @ApiProperty()
  expiresAt: Date;

  @ApiProperty({ type: String, nullable: true, example: 'Mozilla/5.0 ...' })
  userAgent: string | null;

  @ApiProperty({ type: String, nullable: true, example: '203.0.113.7' })
  ip: string | null;
}
