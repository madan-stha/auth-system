import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { AppUser } from '../app-users/app-user.entity';

/**
 * One login of an app's user. Holds a hash of the session's only valid
 * refresh token; every refresh replaces it. Ending the session is a change
 * to this same row, so it always wins over a refresh running at that moment.
 */
@Entity('app_sessions')
export class AppSession {
  @PrimaryGeneratedColumn()
  id: number;

  // The `sid` claim of the session's access tokens
  @Index('UQ_app_sessions_public_id', { unique: true })
  @Column({ length: 36 })
  publicId: string;

  @Index('IDX_app_sessions_user_id')
  @ManyToOne(() => AppUser, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({
    name: 'userId',
    foreignKeyConstraintName: 'FK_app_sessions_user',
  })
  user: AppUser;

  // First half of the refresh token: finds the session, also for old tokens.
  // Not shown anywhere else, so knowing it means having held a token.
  @Index('UQ_app_sessions_token_family', { unique: true })
  @Column({ length: 32 })
  tokenFamily: string;

  // SHA-256 of the current refresh token
  @Column({ length: 64 })
  tokenHash: string;

  // Granted scopes, separated by spaces
  @Column({ length: 100, default: '' })
  scope: string;

  @Column()
  startedAt: Date;

  // Last login or refresh
  @Column()
  lastActiveAt: Date;

  @Index('IDX_app_sessions_expires_at')
  @Column()
  expiresAt: Date;

  @Column({ type: 'datetime', nullable: true })
  revokedAt: Date | null;

  // The user's browser at login, not the app's server
  @Column({ type: 'varchar', length: 255, nullable: true })
  userAgent: string | null;

  @Column({ type: 'varchar', length: 45, nullable: true })
  ip: string | null;
}
