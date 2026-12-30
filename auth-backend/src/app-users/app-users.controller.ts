import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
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
import { AppUsersService } from './app-users.service';
import {
  AppUserListDto,
  AppUserResponseDto,
  ListAppUsersQuery,
} from './dto/app-user.dto';

/** The end users of an app, as seen by the developer who owns it. */
@ApiTags('app users')
@ApiBearerAuth('access-token')
@ApiBadRequestResponse({ type: ErrorResponseDto })
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@ApiNotFoundResponse({
  type: ErrorResponseDto,
  description: 'No such app or user, or it belongs to another developer',
})
@UseGuards(JwtAuthGuard)
@Controller('applications/:clientId/users')
export class AppUsersController {
  constructor(private readonly appUsers: AppUsersService) {}

  @Get()
  @ApiOperation({ summary: "List your app's users, newest first" })
  @ApiOkResponse({ type: AppUserListDto })
  list(
    @CurrentUser() developer: AuthUser,
    @Param('clientId') clientId: string,
    @Query() query: ListAppUsersQuery,
  ) {
    return this.appUsers.list(developer.id, clientId, query);
  }

  @Get(':userId')
  @ApiOperation({ summary: "Get one of your app's users" })
  @ApiOkResponse({ type: AppUserResponseDto })
  get(
    @CurrentUser() developer: AuthUser,
    @Param('clientId') clientId: string,
    @Param('userId', new ParseUUIDPipe()) userId: string,
  ) {
    return this.appUsers.get(developer.id, clientId, userId);
  }

  @Delete(':userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Delete one of your app's users" })
  @ApiNoContentResponse({ description: 'User deleted' })
  async remove(
    @CurrentUser() developer: AuthUser,
    @Param('clientId') clientId: string,
    @Param('userId', new ParseUUIDPipe()) userId: string,
  ): Promise<void> {
    await this.appUsers.remove(developer.id, clientId, userId);
  }
}
