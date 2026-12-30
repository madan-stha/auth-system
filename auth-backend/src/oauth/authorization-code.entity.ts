import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { AppUser } from '../app-users/app-user.entity';
import { Application } from '../applications/application.entity';

/**
 * A one-time code handed to an app after a user logs in. The app exchanges
 * it for tokens within a minute.
 */
@Entity('authorization_codes')
export class AuthorizationCode {
  @PrimaryGeneratedColumn()
  id: number;

  // SHA-256 of the code. The code itself is never stored.
  @Index('UQ_authorization_codes_code_hash', { unique: true })
  @Column({ length: 64 })
  codeHash: string;

  @Index('IDX_authorization_codes_application_id')
  @ManyToOne(() => Application, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({
    name: 'applicationId',
    foreignKeyConstraintName: 'FK_authorization_codes_application',
  })
  application: Application;

  @Index('IDX_authorization_codes_user_id')
  @ManyToOne(() => AppUser, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({
    name: 'userId',
    foreignKeyConstraintName: 'FK_authorization_codes_user',
  })
  user: AppUser;

  // Must be repeated exactly when the code is exchanged
  @Column({ type: 'text' })
  redirectUri: string;

  // PKCE (RFC 7636): base64url SHA-256 of a secret only the app knows
  @Column({ length: 43 })
  codeChallenge: string;

  // The session this code starts, chosen in advance so that a replayed code
  // can end it
  @Column({ length: 36 })
  sessionId: string;

  // Granted scopes, separated by spaces
  @Column({ length: 100, default: '' })
  scope: string;

  // Repeated in the ID token, so the app can match it to its own request
  @Column({ type: 'varchar', length: 512, nullable: true })
  nonce: string | null;

  // The browser that logged in, passed on to the session
  @Column({ type: 'varchar', length: 255, nullable: true })
  userAgent: string | null;

  @Column({ type: 'varchar', length: 45, nullable: true })
  ip: string | null;

  @Index('IDX_authorization_codes_expires_at')
  @Column()
  expiresAt: Date;

  @Column({ type: 'datetime', nullable: true })
  usedAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;
}
