import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsNotEmpty,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { Trim } from '../../common/transforms';
import { IsRedirectUrl } from '../redirect-url.validator';

/** May be left out, but unlike @IsOptional() an explicit null is rejected. */
const MayBeOmitted = () => ValidateIf((_dto, value) => value !== undefined);

const REDIRECT_URLS_DOC = {
  type: String,
  isArray: true,
  example: [
    'https://myshop.example/callback',
    'http://localhost:4000/callback',
  ],
  maxItems: 10,
  description:
    'Where users may return after logging in. HTTPS only, except localhost.',
};

export class CreateApplicationDto {
  @ApiProperty({ example: 'My Shop', maxLength: 100 })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @ApiPropertyOptional(REDIRECT_URLS_DOC)
  @MayBeOmitted()
  @IsArray()
  @ArrayMaxSize(10)
  @ArrayUnique()
  @IsRedirectUrl({ each: true })
  @MaxLength(2000, { each: true })
  redirectUrls?: string[];
}

export class UpdateApplicationDto {
  @ApiPropertyOptional({ example: 'My Shop', maxLength: 100 })
  @MayBeOmitted()
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional({
    ...REDIRECT_URLS_DOC,
    description: `${REDIRECT_URLS_DOC.description} Replaces the whole list.`,
  })
  @MayBeOmitted()
  @IsArray()
  @ArrayMaxSize(10)
  @ArrayUnique()
  @IsRedirectUrl({ each: true })
  @MaxLength(2000, { each: true })
  redirectUrls?: string[];
}

export class ApplicationResponseDto {
  @ApiProperty({ example: 'app_3f9c1b7de2a84c56b0d1e7f2' })
  clientId: string;

  @ApiProperty({ example: 'My Shop' })
  name: string;

  @ApiProperty({ type: [String], example: ['https://myshop.example/callback'] })
  redirectUrls: string[];

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class ApplicationWithSecretDto extends ApplicationResponseDto {
  @ApiProperty({
    example: 'secret_...',
    description: 'Shown only in this response; it cannot be read again',
  })
  clientSecret: string;
}
