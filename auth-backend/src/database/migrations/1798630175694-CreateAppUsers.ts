import { MigrationInterface, QueryRunner } from 'typeorm';

/** End users of registered apps, separate from developer accounts. */
export class CreateAppUsers1798630175694 implements MigrationInterface {
  name = 'CreateAppUsers1798630175694';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE \`app_users\` (\`id\` int NOT NULL AUTO_INCREMENT, \`publicId\` varchar(36) NOT NULL, \`email\` varchar(254) NOT NULL, \`password\` varchar(255) NOT NULL, \`name\` varchar(100) NULL, \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), \`applicationId\` int NOT NULL, UNIQUE INDEX \`UQ_app_users_public_id\` (\`publicId\`), UNIQUE INDEX \`UQ_app_users_application_email\` (\`applicationId\`, \`email\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `ALTER TABLE \`app_users\` ADD CONSTRAINT \`FK_app_users_application\` FOREIGN KEY (\`applicationId\`) REFERENCES \`applications\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`app_users\` DROP FOREIGN KEY \`FK_app_users_application\``,
    );
    await queryRunner.query(`DROP TABLE \`app_users\``);
  }
}
