import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'crypto';
import { Repository } from 'typeorm';
import { ApplicationsService } from '../applications/applications.service';
import { isUniqueViolation } from '../common/database-errors';
import { verifyPassword } from '../common/passwords';
import { AppUser } from './app-user.entity';
import {
  AppUserListDto,
  AppUserResponseDto,
  ListAppUsersQuery,
} from './dto/app-user.dto';

function toResponse(user: AppUser): AppUserResponseDto {
  return {
    id: user.publicId,
    email: user.email,
    name: user.name,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

/**
 * The end users of registered apps. Every query is limited to one app, and
 * the developer-facing methods first check that the app is the developer's.
 */
@Injectable()
export class AppUsersService {
  constructor(
    @InjectRepository(AppUser)
    private readonly usersRepo: Repository<AppUser>,
    private readonly applications: ApplicationsService,
  ) {}

  /** Signs a user up to one app. Only the hosted login page calls this. */
  async register(
    applicationId: number,
    email: string,
    password: string,
    name?: string,
  ): Promise<AppUser> {
    const user = this.usersRepo.create({
      publicId: randomUUID(),
      application: { id: applicationId },
      email,
      password: await bcrypt.hash(password, 10),
      name: name ?? null,
    });
    try {
      return await this.usersRepo.save(user);
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new ConflictException(
          'An account with this email already exists',
        );
      }
      throw err;
    }
  }

  /** The app's user with this email, if the password is right. */
  async authenticate(
    applicationId: number,
    email: string,
    password: string,
  ): Promise<AppUser | null> {
    const user = await this.usersRepo
      .createQueryBuilder('user')
      .addSelect('user.password')
      .where('user.applicationId = :applicationId', { applicationId })
      .andWhere('user.email = :email', { email })
      .getOne();
    return (await verifyPassword(password, user?.password)) ? user : null;
  }

  async list(
    ownerId: number,
    clientId: string,
    { limit, offset }: ListAppUsersQuery,
  ): Promise<AppUserListDto> {
    const app = await this.applications.findOwned(ownerId, clientId);
    const [users, total] = await this.usersRepo.findAndCount({
      where: { application: { id: app.id } },
      order: { id: 'DESC' }, // newest first
      take: limit,
      skip: offset,
    });
    return { total, users: users.map(toResponse) };
  }

  async get(
    ownerId: number,
    clientId: string,
    userId: string,
  ): Promise<AppUserResponseDto> {
    const app = await this.applications.findOwned(ownerId, clientId);
    const user = await this.usersRepo.findOne({
      where: { publicId: userId, application: { id: app.id } },
    });
    if (!user) throw new NotFoundException('User not found');
    return toResponse(user);
  }

  async remove(
    ownerId: number,
    clientId: string,
    userId: string,
  ): Promise<void> {
    const app = await this.applications.findOwned(ownerId, clientId);
    const result = await this.usersRepo.delete({
      publicId: userId,
      application: { id: app.id },
    });
    if (!result.affected) throw new NotFoundException('User not found');
  }
}
