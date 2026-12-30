import { MigrationInterface, QueryRunner } from 'typeorm';

/** Login sessions of app users, and what a code must pass on to them. */
export class CreateAppSessions1798631982142 implements MigrationInterface {
  name = 'CreateAppSessions1798631982142';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE \`app_sessions\` (\`id\` int NOT NULL AUTO_INCREMENT, \`publicId\` varchar(36) NOT NULL, \`tokenFamily\` varchar(32) NOT NULL, \`tokenHash\` varchar(64) NOT NULL, \`startedAt\` datetime NOT NULL, \`lastActiveAt\` datetime NOT NULL, \`expiresAt\` datetime NOT NULL, \`revokedAt\` datetime NULL, \`userAgent\` varchar(255) NULL, \`ip\` varchar(45) NULL, \`userId\` int NOT NULL, UNIQUE INDEX \`UQ_app_sessions_public_id\` (\`publicId\`), UNIQUE INDEX \`UQ_app_sessions_token_family\` (\`tokenFamily\`), INDEX \`IDX_app_sessions_user_id\` (\`userId\`), INDEX \`IDX_app_sessions_expires_at\` (\`expiresAt\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `ALTER TABLE \`app_sessions\` ADD CONSTRAINT \`FK_app_sessions_user\` FOREIGN KEY (\`userId\`) REFERENCES \`app_users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    // Codes live for one minute; anyone in the middle of a login retries it
    await queryRunner.query(`DELETE FROM \`authorization_codes\``);
    await queryRunner.query(
      `ALTER TABLE \`authorization_codes\`
         ADD \`sessionId\` varchar(36) NOT NULL,
         ADD \`userAgent\` varchar(255) NULL,
         ADD \`ip\` varchar(45) NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`authorization_codes\`
         DROP COLUMN \`ip\`,
         DROP COLUMN \`userAgent\`,
         DROP COLUMN \`sessionId\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`app_sessions\` DROP FOREIGN KEY \`FK_app_sessions_user\``,
    );
    await queryRunner.query(`DROP TABLE \`app_sessions\``);
  }
}
