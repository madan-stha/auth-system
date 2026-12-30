import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes, timingSafeEqual } from 'crypto';
import { FindOptionsWhere, Repository } from 'typeorm';
import { Application } from './application.entity';
import {
  ApplicationResponseDto,
  ApplicationWithSecretDto,
  CreateApplicationDto,
  UpdateApplicationDto,
} from './dto/application.dto';

/**
 * Client secrets are 256 random bits, so a fast hash is enough: unlike a
 * password there is nothing to guess.
 */
export function hashClientSecret(secret: string): string {
  return createHash('sha256').update(secret).digest('hex');
}

const newClientId = () => `app_${randomBytes(12).toString('hex')}`;
const newClientSecret = () => `secret_${randomBytes(32).toString('base64url')}`;

/** Only these fields leave the API: no internal id, owner or secret hash. */
function toResponse(app: Application): ApplicationResponseDto {
  return {
    clientId: app.clientId,
    name: app.name,
    type: app.type,
    redirectUrls: app.redirectUrls,
    postLogoutRedirectUrls: app.postLogoutRedirectUrls,
    allowedOrigins: app.allowedOrigins,
    createdAt: app.createdAt,
    updatedAt: app.updatedAt,
  };
}

/**
 * Manages a developer's apps. Every query is limited to the owner, so another
 * developer's app is answered with 404, the same as one that doesn't exist.
 */
@Injectable()
export class ApplicationsService {
  constructor(
    @InjectRepository(Application)
    private readonly appsRepo: Repository<Application>,
  ) {}

  async create(
    ownerId: number,
    dto: CreateApplicationDto,
  ): Promise<ApplicationWithSecretDto> {
    const type = dto.type ?? 'confidential';
    const clientSecret =
      type === 'confidential' ? newClientSecret() : undefined;
    const app = await this.appsRepo.save(
      this.appsRepo.create({
        clientId: newClientId(),
        type,
        clientSecretHash: clientSecret ? hashClientSecret(clientSecret) : null,
        name: dto.name,
        redirectUrls: dto.redirectUrls ?? [],
        postLogoutRedirectUrls: dto.postLogoutRedirectUrls ?? [],
        allowedOrigins: dto.allowedOrigins ?? [],
        owner: { id: ownerId },
      }),
    );
    return { ...toResponse(app), ...(clientSecret && { clientSecret }) };
  }

  async list(ownerId: number): Promise<ApplicationResponseDto[]> {
    const apps = await this.appsRepo.find({
      where: { owner: { id: ownerId } },
      order: { id: 'ASC' },
    });
    return apps.map(toResponse);
  }

  /** The app itself, for use by other services. 404 if it isn't the owner's. */
  async findOwned(ownerId: number, clientId: string): Promise<Application> {
    const app = await this.appsRepo.findOne({
      where: this.owned(ownerId, clientId),
    });
    if (!app) throw new NotFoundException('Application not found');
    return app;
  }

  /** Any registered app. For login requests, not for developers. */
  async findByClientId(clientId: string): Promise<Application | null> {
    return this.appsRepo.findOne({ where: { clientId } });
  }

  /** The app, if the secret is right. */
  async authenticate(
    clientId: string,
    clientSecret: string,
  ): Promise<Application | null> {
    const app = await this.appsRepo
      .createQueryBuilder('app')
      .addSelect('app.clientSecretHash')
      .where('app.clientId = :clientId', { clientId })
      .getOne();
    if (!app?.clientSecretHash) return null;
    const matches = timingSafeEqual(
      Buffer.from(app.clientSecretHash),
      Buffer.from(hashClientSecret(clientSecret)),
    );
    return matches ? app : null;
  }

  async get(
    ownerId: number,
    clientId: string,
  ): Promise<ApplicationResponseDto> {
    return toResponse(await this.findOwned(ownerId, clientId));
  }

  async update(ownerId: number, clientId: string, dto: UpdateApplicationDto) {
    const { name, redirectUrls, postLogoutRedirectUrls, allowedOrigins } = dto;
    const changes = Object.fromEntries(
      Object.entries({
        name,
        redirectUrls,
        postLogoutRedirectUrls,
        allowedOrigins,
      }).filter(([, value]) => value !== undefined),
    );

    if (Object.keys(changes).length > 0) {
      await this.appsRepo.update(this.owned(ownerId, clientId), changes);
    }
    return this.get(ownerId, clientId);
  }

  /** Replaces the client secret. The old one stops working immediately. */
  async rotateSecret(
    ownerId: number,
    clientId: string,
  ): Promise<ApplicationWithSecretDto> {
    const { type } = await this.findOwned(ownerId, clientId);
    if (type === 'public') {
      throw new BadRequestException('Public apps have no client secret');
    }
    const clientSecret = newClientSecret();
    await this.appsRepo.update(this.owned(ownerId, clientId), {
      clientSecretHash: hashClientSecret(clientSecret),
    });
    return { ...(await this.get(ownerId, clientId)), clientSecret };
  }

  async remove(ownerId: number, clientId: string): Promise<void> {
    const result = await this.appsRepo.delete(this.owned(ownerId, clientId));
    if (!result.affected) throw new NotFoundException('Application not found');
  }

  private owned(
    ownerId: number,
    clientId: string,
  ): FindOptionsWhere<Application> {
    return { clientId, owner: { id: ownerId } };
  }
}
