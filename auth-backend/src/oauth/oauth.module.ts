import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppUsersModule } from '../app-users/app-users.module';
import { ApplicationsModule } from '../applications/applications.module';
import { KeysModule } from '../keys/keys.module';
import { AuthorizationCode } from './authorization-code.entity';
import { AuthorizationCodesService } from './authorization-codes.service';
import { AuthorizeController } from './authorize.controller';
import { TokenController } from './token.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([AuthorizationCode]),
    ApplicationsModule,
    AppUsersModule,
    KeysModule,
  ],
  controllers: [AuthorizeController, TokenController],
  providers: [AuthorizationCodesService],
})
export class OAuthModule {}
