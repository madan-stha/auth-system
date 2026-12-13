import {
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { NormalizeEmail, TrimOrUndefined } from '../../common/transforms';

export class RegisterDto {
  @ApiProperty({
    example: 'jane@example.com',
    maxLength: 254,
    description: 'Trimmed and lowercased before it is stored',
  })
  @NormalizeEmail()
  @IsEmail({}, { message: 'email must be a valid email address' })
  @MaxLength(254)
  email: string;

  @ApiProperty({
    example: 'Passw0rd!',
    minLength: 8,
    maxLength: 72,
    description:
      'At least one lowercase letter, one uppercase letter and one number',
  })
  @IsString()
  @MinLength(8)
  // bcrypt only uses the first 72 bytes of a password
  @MaxLength(72)
  @Matches(/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/, {
    message:
      'password must contain at least one lowercase letter, one uppercase letter and one number',
  })
  password: string;

  @ApiPropertyOptional({ example: 'Jane Doe', maxLength: 100 })
  @TrimOrUndefined()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string;
}
