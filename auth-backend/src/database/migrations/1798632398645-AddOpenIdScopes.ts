import { MigrationInterface, QueryRunner } from 'typeorm';

/** What an app asked for at login. Existing sessions keep no extra scopes. */
export class AddOpenIdScopes1798632398645 implements MigrationInterface {
  name = 'AddOpenIdScopes1798632398645';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`authorization_codes\`
         ADD \`scope\` varchar(100) NOT NULL DEFAULT '',
         ADD \`nonce\` varchar(512) NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`app_sessions\` ADD \`scope\` varchar(100) NOT NULL DEFAULT ''`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`app_sessions\` DROP COLUMN \`scope\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`authorization_codes\` DROP COLUMN \`nonce\`, DROP COLUMN \`scope\``,
    );
  }
}
