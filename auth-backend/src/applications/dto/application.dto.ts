import { applyDecorators } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsString,
  MaxLength,
  ValidateIf,
  ValidationOptions,
} from 'class-validator';
import { Trim } from '../../common/transforms';
import { ApplicationType } from '../application.entity';
import { IsOrigin } from '../origin.validator';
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

const POST_LOGOUT_DOC = {
  type: String,
  isArray: true,
  example: ['https://myshop.example/'],
  maxItems: 10,
  description: 'Where users may return after logging out. Same rules.',
};

const ORIGINS_DOC = {
  type: String,
  isArray: true,
  example: ['https://myshop.example'],
  maxItems: 10,
  description:
    'Websites whose scripts may call the token and userinfo endpoints. ' +
    'Only needed for apps that do this in the browser.',
};

/** An optional list of at most 10 different addresses. */
const IsUrlList = (rule: (options: ValidationOptions) => PropertyDecorator) =>
  applyDecorators(
    MayBeOmitted(),
    IsArray(),
    ArrayMaxSize(10),
    ArrayUnique(),
    rule({ each: true }),
    MaxLength(2000, { each: true }),
  );

export class CreateApplicationDto {
  @ApiPropertyOptional({
    enum: ['confidential', 'public'],
    default: 'confidential',
    description:
      'Public apps have no backend (single-page or mobile apps) and get no ' +
      'secret. Cannot be changed later.',
  })
  @MayBeOmitted()
  @IsIn(['confidential', 'public'])
  type?: ApplicationType;

  @ApiProperty({ example: 'My Shop', maxLength: 100 })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @ApiPropertyOptional(REDIRECT_URLS_DOC)
  @IsUrlList(IsRedirectUrl)
  redirectUrls?: string[];

  @ApiPropertyOptional(POST_LOGOUT_DOC)
  @IsUrlList(IsRedirectUrl)
  postLogoutRedirectUrls?: string[];

  @ApiPropertyOptional(ORIGINS_DOC)
  @IsUrlList(IsOrigin)
  allowedOrigins?: string[];
}

/** A list that is sent replaces the whole old list. */
export class UpdateApplicationDto {
  @ApiPropertyOptional({ example: 'My Shop', maxLength: 100 })
  @MayBeOmitted()
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional(REDIRECT_URLS_DOC)
  @IsUrlList(IsRedirectUrl)
  redirectUrls?: string[];

  @ApiPropertyOptional(POST_LOGOUT_DOC)
  @IsUrlList(IsRedirectUrl)
  postLogoutRedirectUrls?: string[];

  @ApiPropertyOptional(ORIGINS_DOC)
  @IsUrlList(IsOrigin)
  allowedOrigins?: string[];
}

export class ApplicationResponseDto {
  @ApiProperty({ example: 'app_3f9c1b7de2a84c56b0d1e7f2' })
  clientId: string;

  @ApiProperty({ example: 'My Shop' })
  name: string;

  @ApiProperty({ type: [String], example: ['https://myshop.example/callback'] })
  redirectUrls: string[];

  @ApiProperty({ enum: ['confidential', 'public'] })
  type: ApplicationType;

  @ApiProperty({ type: [String], example: ['https://myshop.example/'] })
  postLogoutRedirectUrls: string[];

  @ApiProperty({ type: [String], example: ['https://myshop.example'] })
  allowedOrigins: string[];

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class ApplicationWithSecretDto extends ApplicationResponseDto {
  @ApiPropertyOptional({
    example: 'secret_...',
    description:
      'Shown only in this response; it cannot be read again. Public apps ' +
      'have none.',
  })
  clientSecret?: string;
}
