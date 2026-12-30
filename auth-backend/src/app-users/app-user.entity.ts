import { Exclude } from 'class-transformer';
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
import { Application } from '../applications/application.entity';

/**
 * An end user of one registered app. Kept apart from `users`, which holds
 * developer accounts. The same email in two apps is two unrelated users,
 * each with their own password.
 */
@Entity('app_users')
@Index('UQ_app_users_application_email', ['application', 'email'], {
  unique: true,
})
export class AppUser {
  // Internal only; outside the database a user is identified by publicId
  @PrimaryGeneratedColumn()
  id: number;

  // Random, so ids don't reveal how many users the platform has
  @Index('UQ_app_users_public_id', { unique: true })
  @Column({ length: 36 })
  publicId: string;

  // Deleting an app deletes its users
  @ManyToOne(() => Application, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({
    name: 'applicationId',
    foreignKeyConstraintName: 'FK_app_users_application',
  })
  application: Application;

  @Column({ length: 254 })
  email: string;

  // Never loaded unless a query asks for it, and never serialized
  @Exclude({ toPlainOnly: true })
  @Column({ select: false })
  password: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  name: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
