import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/** Public half of a signing key, as published in the JWKS (RFC 7517). */
export interface PublicJwk {
  kty: 'RSA';
  n: string;
  e: string;
  kid: string;
  use: 'sig';
  alg: 'RS256';
}

/**
 * An RSA key pair that signs access tokens. A key is published from the
 * moment it is created, signs from `activeFrom` until a newer key takes
 * over, and stays published until `expiresAt` so that the tokens it signed
 * can still be verified.
 */
@Entity('signing_keys')
export class SigningKey {
  @PrimaryGeneratedColumn()
  id: number;

  @Index('UQ_signing_keys_kid', { unique: true })
  @Column({ length: 36 })
  kid: string;

  @Column({ type: 'simple-json' })
  publicJwk: PublicJwk;

  // PKCS#8 PEM, encrypted with a key derived from KEY_ENCRYPTION_SECRET
  @Column({ type: 'text' })
  encryptedPrivateKey: string;

  @Column()
  activeFrom: Date;

  // Null until a newer key replaces this one
  @Column({ type: 'datetime', nullable: true })
  expiresAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;
}
