import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from '../users/user.entity';

/**
 * Confidential apps have a backend that keeps a secret. Public apps run
 * entirely on the user's device, where nothing can be kept secret, so they
 * have none and rely on PKCE and their registered addresses.
 */
export type ApplicationType = 'confidential' | 'public';

/**
 * An app that a developer has registered to use Auth System for its login.
 * Owned by one developer account (a row in `users`).
 */
@Entity('applications')
export class Application {
  // Internal only; the API identifies apps by clientId
  @PrimaryGeneratedColumn()
  id: number;

  @Index('UQ_applications_client_id', { unique: true })
  @Column({ length: 36 })
  clientId: string;

  // SHA-256 of the client secret. The secret itself is never stored, and the
  // hash is only loaded by queries that ask for it. Null for public apps.
  @Column({ type: 'varchar', length: 64, nullable: true, select: false })
  clientSecretHash: string | null;

  @Column({ type: 'varchar', length: 20, default: 'confidential' })
  type: ApplicationType;

  @Column({ length: 100 })
  name: string;

  // Where users may be sent back to after logging in (exact matches only)
  @Column({ type: 'simple-json' })
  redirectUrls: string[];

  // Where users may be sent back to after logging out (exact matches only)
  @Column({ type: 'simple-json' })
  postLogoutRedirectUrls: string[];

  // Websites whose scripts may call the token and userinfo endpoints
  @Column({ type: 'simple-json' })
  allowedOrigins: string[];

  // Deleting a developer account deletes its apps
  @Index('IDX_applications_owner_id')
  @ManyToOne(() => User, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({
    name: 'ownerId',
    foreignKeyConstraintName: 'FK_applications_owner',
  })
  owner: User;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
