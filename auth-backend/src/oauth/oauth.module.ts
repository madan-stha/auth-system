import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppUsersModule } from '../app-users/app-users.module';
import { ApplicationsModule } from '../applications/applications.module';
import { KeysModule } from '../keys/keys.module';
import { AppSession } from './app-session.entity';
import { AppSessionsService } from './app-sessions.service';
import { AuthorizationCode } from './authorization-code.entity';
import { AuthorizationCodesService } from './authorization-codes.service';
import { AuthorizeController } from './authorize.controller';
import { ClientAuthenticator } from './client-authenticator';
import { DiscoveryController } from './discovery.controller';
import { LogoutController } from './logout.controller';
import { RevokeController } from './revoke.controller';
import { TokenController } from './token.controller';
import { UserInfoController } from './userinfo.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([AuthorizationCode, AppSession]),
    ApplicationsModule,
    AppUsersModule,
    KeysModule,
  ],
  controllers: [
    AuthorizeController,
    TokenController,
    RevokeController,
    LogoutController,
    UserInfoController,
    DiscoveryController,
  ],
  providers: [
    AuthorizationCodesService,
    AppSessionsService,
    ClientAuthenticator,
  ],
})
export class OAuthModule {}
