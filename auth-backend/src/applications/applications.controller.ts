import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../auth/auth-user';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ErrorResponseDto } from '../common/dto/error-response.dto';
import { ApplicationsService } from './applications.service';
import {
  ApplicationResponseDto,
  ApplicationWithSecretDto,
  CreateApplicationDto,
  UpdateApplicationDto,
} from './dto/application.dto';

const NOT_FOUND = {
  type: ErrorResponseDto,
  description: 'No such app, or it belongs to another developer',
};

/** The apps of the signed-in developer. */
@ApiTags('applications')
@ApiBearerAuth('access-token')
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@UseGuards(JwtAuthGuard)
@Controller('applications')
export class ApplicationsController {
  constructor(private readonly applications: ApplicationsService) {}

  @Post()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Register an app',
    description: 'Returns the client secret once. Only its hash is stored.',
  })
  @ApiCreatedResponse({ type: ApplicationWithSecretDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  create(@CurrentUser() user: AuthUser, @Body() body: CreateApplicationDto) {
    return this.applications.create(user.id, body);
  }

  @Get()
  @ApiOperation({ summary: 'List your apps' })
  @ApiOkResponse({ type: ApplicationResponseDto, isArray: true })
  list(@CurrentUser() user: AuthUser) {
    return this.applications.list(user.id);
  }

  @Get(':clientId')
  @ApiOperation({ summary: 'Get one of your apps' })
  @ApiOkResponse({ type: ApplicationResponseDto })
  @ApiNotFoundResponse(NOT_FOUND)
  get(@CurrentUser() user: AuthUser, @Param('clientId') clientId: string) {
    return this.applications.get(user.id, clientId);
  }

  @Patch(':clientId')
  @ApiOperation({ summary: 'Change the name or redirect URLs' })
  @ApiOkResponse({ type: ApplicationResponseDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse(NOT_FOUND)
  update(
    @CurrentUser() user: AuthUser,
    @Param('clientId') clientId: string,
    @Body() body: UpdateApplicationDto,
  ) {
    return this.applications.update(user.id, clientId, body);
  }

  @Post(':clientId/rotate-secret')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Replace the client secret',
    description: 'The old secret stops working immediately.',
  })
  @ApiCreatedResponse({ type: ApplicationWithSecretDto })
  @ApiNotFoundResponse(NOT_FOUND)
  rotateSecret(
    @CurrentUser() user: AuthUser,
    @Param('clientId') clientId: string,
  ) {
    return this.applications.rotateSecret(user.id, clientId);
  }

  @Delete(':clientId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an app' })
  @ApiNoContentResponse({ description: 'App deleted' })
  @ApiNotFoundResponse(NOT_FOUND)
  async remove(
    @CurrentUser() user: AuthUser,
    @Param('clientId') clientId: string,
  ): Promise<void> {
    await this.applications.remove(user.id, clientId);
  }
}
