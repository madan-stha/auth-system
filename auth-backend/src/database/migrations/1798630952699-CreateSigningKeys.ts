import { MigrationInterface, QueryRunner } from 'typeorm';

/** Key pairs that sign access tokens. The first is created on first use. */
export class CreateSigningKeys1798630952699 implements MigrationInterface {
  name = 'CreateSigningKeys1798630952699';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE \`signing_keys\` (\`id\` int NOT NULL AUTO_INCREMENT, \`kid\` varchar(36) NOT NULL, \`publicJwk\` text NOT NULL, \`encryptedPrivateKey\` text NOT NULL, \`activeFrom\` datetime NOT NULL, \`expiresAt\` datetime NULL, \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), UNIQUE INDEX \`UQ_signing_keys_kid\` (\`kid\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE \`signing_keys\``);
  }
}
