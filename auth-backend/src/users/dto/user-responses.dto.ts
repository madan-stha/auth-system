import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Role } from '../../auth/roles/role.enum';
import { UsersSummary } from '../users.service';

/** A user as returned by the API (the password hash is never included). */
export class UserResponseDto {
  @ApiProperty({ example: 1 })
  id: number;

  @ApiProperty({ example: 'jane@example.com' })
  email: string;

  @ApiPropertyOptional({ example: 'Jane Doe', nullable: true })
  name?: string;

  @ApiProperty({ enum: Role, example: Role.USER })
  role: Role;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class UsersSummaryDto implements UsersSummary {
  @ApiProperty({ example: 42 })
  totalUsers: number;

  @ApiProperty({ example: 2 })
  admins: number;

  @ApiProperty({ example: 5 })
  newUsersLast7Days: number;

  @ApiProperty({
    example: 17,
    description: 'Refresh tokens that are neither revoked nor expired',
  })
  activeSessions: number;

  @ApiProperty({ example: '2026-12-13T10:00:00.000Z' })
  generatedAt: string;
}
