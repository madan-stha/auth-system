import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Apps without a secret, the sites that may call the token endpoint from a
 * browser, and where users may go after logging out. Existing apps keep
 * their secret and start with empty lists.
 */
export class AddPublicAppsAndLogout1798634231864 implements MigrationInterface {
  name = 'AddPublicAppsAndLogout1798634231864';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // MySQL text columns can't have a default, so fill them in between
    await queryRunner.query(
      `ALTER TABLE \`applications\`
         ADD \`type\` varchar(20) NOT NULL DEFAULT 'confidential',
         ADD \`allowedOrigins\` text NULL,
         ADD \`postLogoutRedirectUrls\` text NULL,
         MODIFY \`clientSecretHash\` varchar(64) NULL`,
    );
    await queryRunner.query(
      `UPDATE \`applications\` SET \`allowedOrigins\` = '[]', \`postLogoutRedirectUrls\` = '[]', \`updatedAt\` = \`updatedAt\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`applications\`
         MODIFY \`allowedOrigins\` text NOT NULL,
         MODIFY \`postLogoutRedirectUrls\` text NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Keeps public apps and their users: they get a random secret that
    // nobody knows, which the developer can replace.
    await queryRunner.query(
      `UPDATE \`applications\` SET \`clientSecretHash\` = SHA2(RANDOM_BYTES(32), 256) WHERE \`clientSecretHash\` IS NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`applications\`
         MODIFY \`clientSecretHash\` varchar(64) NOT NULL,
         DROP COLUMN \`postLogoutRedirectUrls\`,
         DROP COLUMN \`allowedOrigins\`,
         DROP COLUMN \`type\``,
    );
  }
}
