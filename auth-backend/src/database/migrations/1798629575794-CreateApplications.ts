import { MigrationInterface, QueryRunner } from 'typeorm';

/** Apps registered by developers. Existing accounts are not changed. */
export class CreateApplications1798629575794 implements MigrationInterface {
  name = 'CreateApplications1798629575794';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE \`applications\` (\`id\` int NOT NULL AUTO_INCREMENT, \`clientId\` varchar(36) NOT NULL, \`clientSecretHash\` varchar(64) NOT NULL, \`name\` varchar(100) NOT NULL, \`redirectUrls\` text NOT NULL, \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), \`ownerId\` int NOT NULL, UNIQUE INDEX \`UQ_applications_client_id\` (\`clientId\`), INDEX \`IDX_applications_owner_id\` (\`ownerId\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `ALTER TABLE \`applications\` ADD CONSTRAINT \`FK_applications_owner\` FOREIGN KEY (\`ownerId\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`applications\` DROP FOREIGN KEY \`FK_applications_owner\``,
    );
    await queryRunner.query(`DROP TABLE \`applications\``);
  }
}
