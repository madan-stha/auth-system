import { MigrationInterface, QueryRunner } from 'typeorm';

/** One-time codes that apps exchange for tokens after a hosted login. */
export class CreateAuthorizationCodes1798631544132 implements MigrationInterface {
  name = 'CreateAuthorizationCodes1798631544132';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE \`authorization_codes\` (\`id\` int NOT NULL AUTO_INCREMENT, \`codeHash\` varchar(64) NOT NULL, \`redirectUri\` text NOT NULL, \`codeChallenge\` varchar(43) NOT NULL, \`expiresAt\` datetime NOT NULL, \`usedAt\` datetime NULL, \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`applicationId\` int NOT NULL, \`userId\` int NOT NULL, UNIQUE INDEX \`UQ_authorization_codes_code_hash\` (\`codeHash\`), INDEX \`IDX_authorization_codes_application_id\` (\`applicationId\`), INDEX \`IDX_authorization_codes_user_id\` (\`userId\`), INDEX \`IDX_authorization_codes_expires_at\` (\`expiresAt\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `ALTER TABLE \`authorization_codes\` ADD CONSTRAINT \`FK_authorization_codes_application\` FOREIGN KEY (\`applicationId\`) REFERENCES \`applications\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`authorization_codes\` ADD CONSTRAINT \`FK_authorization_codes_user\` FOREIGN KEY (\`userId\`) REFERENCES \`app_users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`authorization_codes\` DROP FOREIGN KEY \`FK_authorization_codes_user\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`authorization_codes\` DROP FOREIGN KEY \`FK_authorization_codes_application\``,
    );
    await queryRunner.query(`DROP TABLE \`authorization_codes\``);
  }
}
