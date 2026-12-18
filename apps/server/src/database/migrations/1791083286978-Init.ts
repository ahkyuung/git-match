import { MigrationInterface, QueryRunner } from "typeorm";

export class Init1791083286978 implements MigrationInterface {
    name = 'Init1791083286978'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE \`users\` (\`id\` int UNSIGNED NOT NULL AUTO_INCREMENT, \`github_id\` varchar(20) NOT NULL, \`github_login\` varchar(39) NOT NULL, \`avatar_url\` varchar(255) NOT NULL, \`github_token_encrypted\` text NULL, \`status\` varchar(20) NOT NULL DEFAULT 'onboarding', \`last_synced_at\` datetime NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), UNIQUE INDEX \`IDX_09a2296ade1053a0cc4080bda4\` (\`github_id\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`);
        await queryRunner.query(`CREATE TABLE \`blocks\` (\`id\` int UNSIGNED NOT NULL AUTO_INCREMENT, \`blocker_id\` int UNSIGNED NOT NULL, \`blocked_id\` int UNSIGNED NOT NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), INDEX \`IDX_8aa6c887bed61ad10829450f2f\` (\`blocked_id\`), UNIQUE INDEX \`IDX_806f6a5d38d031cdd868fd5e37\` (\`blocker_id\`, \`blocked_id\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`);
        await queryRunner.query(`CREATE TABLE \`card_reactions\` (\`id\` int UNSIGNED NOT NULL AUTO_INCREMENT, \`actor_id\` int UNSIGNED NOT NULL, \`target_id\` int UNSIGNED NOT NULL, \`type\` varchar(10) NOT NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), INDEX \`IDX_dd89c9b1bc0d2a110cf3722911\` (\`target_id\`), UNIQUE INDEX \`IDX_3502ad24fa04650031b02655ef\` (\`actor_id\`, \`target_id\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`);
        await queryRunner.query(`CREATE TABLE \`github_repos\` (\`id\` int UNSIGNED NOT NULL AUTO_INCREMENT, \`user_id\` int UNSIGNED NOT NULL, \`github_repo_id\` varchar(20) NOT NULL, \`name\` varchar(100) NOT NULL, \`description\` varchar(400) NULL, \`url\` varchar(255) NOT NULL, \`primary_language\` varchar(50) NULL, \`stars\` int UNSIGNED NOT NULL DEFAULT '0', \`pushed_at\` datetime NULL, \`is_pinned\` tinyint NOT NULL DEFAULT 0, \`pinned_order\` tinyint UNSIGNED NULL, UNIQUE INDEX \`IDX_0ed7fd9e4add495d7c896c27f4\` (\`user_id\`, \`github_repo_id\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`);
        await queryRunner.query(`CREATE TABLE \`interests\` (\`id\` int UNSIGNED NOT NULL AUTO_INCREMENT, \`name\` varchar(30) NOT NULL, UNIQUE INDEX \`IDX_616348777087f88bb8cb743e60\` (\`name\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`);
        await queryRunner.query(`CREATE TABLE \`matches\` (\`id\` int UNSIGNED NOT NULL AUTO_INCREMENT, \`user_a_id\` int UNSIGNED NOT NULL, \`user_b_id\` int UNSIGNED NOT NULL, \`status\` varchar(10) NOT NULL DEFAULT 'active', \`last_message_at\` datetime NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`closed_at\` datetime NULL, INDEX \`IDX_aafb9a58987255601ad58e5a18\` (\`user_b_id\`), UNIQUE INDEX \`IDX_c4e1d80573e77273ba24c83d6d\` (\`user_a_id\`, \`user_b_id\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`);
        await queryRunner.query(`CREATE TABLE \`messages\` (\`id\` int UNSIGNED NOT NULL AUTO_INCREMENT, \`match_id\` int UNSIGNED NOT NULL, \`sender_id\` int UNSIGNED NOT NULL, \`content\` varchar(1000) NOT NULL, \`read_at\` datetime NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), INDEX \`IDX_2d0db4cfecdbb9cbb30894ba5e\` (\`match_id\`, \`id\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`);
        await queryRunner.query(`CREATE TABLE \`profiles\` (\`user_id\` int UNSIGNED NOT NULL, \`display_name\` varchar(20) NOT NULL, \`gender\` varchar(20) NOT NULL, \`preferred_genders\` set ('male', 'female', 'nonbinary') NOT NULL, \`birth_year\` smallint UNSIGNED NOT NULL, \`region\` varchar(20) NOT NULL, \`bio\` varchar(300) NOT NULL DEFAULT '', \`age_min\` tinyint UNSIGNED NOT NULL, \`age_max\` tinyint UNSIGNED NOT NULL, \`is_same_region_only\` tinyint NOT NULL DEFAULT 0, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), PRIMARY KEY (\`user_id\`)) ENGINE=InnoDB`);
        await queryRunner.query(`CREATE TABLE \`refresh_tokens\` (\`id\` int UNSIGNED NOT NULL AUTO_INCREMENT, \`user_id\` int UNSIGNED NOT NULL, \`token_hash\` char(64) NOT NULL, \`expires_at\` datetime NOT NULL, \`revoked_at\` datetime NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), INDEX \`IDX_3ddc983c5f7bcf132fd8732c3f\` (\`user_id\`), UNIQUE INDEX \`IDX_a7838d2ba25be1342091b6695f\` (\`token_hash\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`);
        await queryRunner.query(`CREATE TABLE \`reports\` (\`id\` int UNSIGNED NOT NULL AUTO_INCREMENT, \`reporter_id\` int UNSIGNED NOT NULL, \`target_id\` int UNSIGNED NOT NULL, \`reason\` varchar(20) NOT NULL, \`detail\` varchar(500) NOT NULL DEFAULT '', \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), UNIQUE INDEX \`IDX_f0688ac9a0d2f9ed02650a394d\` (\`reporter_id\`, \`target_id\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`);
        await queryRunner.query(`CREATE TABLE \`user_interests\` (\`user_id\` int UNSIGNED NOT NULL, \`interest_id\` int UNSIGNED NOT NULL, INDEX \`IDX_f635c6e4d9fb949a9f62c75053\` (\`interest_id\`), PRIMARY KEY (\`user_id\`, \`interest_id\`)) ENGINE=InnoDB`);
        await queryRunner.query(`CREATE TABLE \`user_languages\` (\`id\` int UNSIGNED NOT NULL AUTO_INCREMENT, \`user_id\` int UNSIGNED NOT NULL, \`name\` varchar(50) NOT NULL, \`bytes\` bigint UNSIGNED NOT NULL, \`percentage\` decimal(5,2) NOT NULL, UNIQUE INDEX \`IDX_c41e491038649128204cce5e8b\` (\`user_id\`, \`name\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`);
        await queryRunner.query(`ALTER TABLE \`blocks\` ADD CONSTRAINT \`FK_74f530c6fbffc357047b263818d\` FOREIGN KEY (\`blocker_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`blocks\` ADD CONSTRAINT \`FK_8aa6c887bed61ad10829450f2f0\` FOREIGN KEY (\`blocked_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`card_reactions\` ADD CONSTRAINT \`FK_80fd069988cdcd128ddb6b6b6e6\` FOREIGN KEY (\`actor_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`card_reactions\` ADD CONSTRAINT \`FK_dd89c9b1bc0d2a110cf37229112\` FOREIGN KEY (\`target_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`github_repos\` ADD CONSTRAINT \`FK_af7a54b80cb4818abcd6d2b4345\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`matches\` ADD CONSTRAINT \`FK_0397956d6bf4ab476badea9d512\` FOREIGN KEY (\`user_a_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`matches\` ADD CONSTRAINT \`FK_aafb9a58987255601ad58e5a183\` FOREIGN KEY (\`user_b_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`messages\` ADD CONSTRAINT \`FK_5fdaf93e2a9fbc143071e7059e0\` FOREIGN KEY (\`match_id\`) REFERENCES \`matches\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`messages\` ADD CONSTRAINT \`FK_22133395bd13b970ccd0c34ab22\` FOREIGN KEY (\`sender_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`profiles\` ADD CONSTRAINT \`FK_9e432b7df0d182f8d292902d1a2\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`refresh_tokens\` ADD CONSTRAINT \`FK_3ddc983c5f7bcf132fd8732c3f4\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`reports\` ADD CONSTRAINT \`FK_9459b9bf907a3807ef7143d2ead\` FOREIGN KEY (\`reporter_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`reports\` ADD CONSTRAINT \`FK_8401422324e7fa80304ed708e09\` FOREIGN KEY (\`target_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`user_interests\` ADD CONSTRAINT \`FK_cb0511a8fabd1a2ac9912f7a9aa\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`user_interests\` ADD CONSTRAINT \`FK_f635c6e4d9fb949a9f62c75053b\` FOREIGN KEY (\`interest_id\`) REFERENCES \`interests\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`user_languages\` ADD CONSTRAINT \`FK_1f9e6f03b56e66eee864aa6af95\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE \`user_languages\` DROP FOREIGN KEY \`FK_1f9e6f03b56e66eee864aa6af95\``);
        await queryRunner.query(`ALTER TABLE \`user_interests\` DROP FOREIGN KEY \`FK_f635c6e4d9fb949a9f62c75053b\``);
        await queryRunner.query(`ALTER TABLE \`user_interests\` DROP FOREIGN KEY \`FK_cb0511a8fabd1a2ac9912f7a9aa\``);
        await queryRunner.query(`ALTER TABLE \`reports\` DROP FOREIGN KEY \`FK_8401422324e7fa80304ed708e09\``);
        await queryRunner.query(`ALTER TABLE \`reports\` DROP FOREIGN KEY \`FK_9459b9bf907a3807ef7143d2ead\``);
        await queryRunner.query(`ALTER TABLE \`refresh_tokens\` DROP FOREIGN KEY \`FK_3ddc983c5f7bcf132fd8732c3f4\``);
        await queryRunner.query(`ALTER TABLE \`profiles\` DROP FOREIGN KEY \`FK_9e432b7df0d182f8d292902d1a2\``);
        await queryRunner.query(`ALTER TABLE \`messages\` DROP FOREIGN KEY \`FK_22133395bd13b970ccd0c34ab22\``);
        await queryRunner.query(`ALTER TABLE \`messages\` DROP FOREIGN KEY \`FK_5fdaf93e2a9fbc143071e7059e0\``);
        await queryRunner.query(`ALTER TABLE \`matches\` DROP FOREIGN KEY \`FK_aafb9a58987255601ad58e5a183\``);
        await queryRunner.query(`ALTER TABLE \`matches\` DROP FOREIGN KEY \`FK_0397956d6bf4ab476badea9d512\``);
        await queryRunner.query(`ALTER TABLE \`github_repos\` DROP FOREIGN KEY \`FK_af7a54b80cb4818abcd6d2b4345\``);
        await queryRunner.query(`ALTER TABLE \`card_reactions\` DROP FOREIGN KEY \`FK_dd89c9b1bc0d2a110cf37229112\``);
        await queryRunner.query(`ALTER TABLE \`card_reactions\` DROP FOREIGN KEY \`FK_80fd069988cdcd128ddb6b6b6e6\``);
        await queryRunner.query(`ALTER TABLE \`blocks\` DROP FOREIGN KEY \`FK_8aa6c887bed61ad10829450f2f0\``);
        await queryRunner.query(`ALTER TABLE \`blocks\` DROP FOREIGN KEY \`FK_74f530c6fbffc357047b263818d\``);
        await queryRunner.query(`DROP INDEX \`IDX_c41e491038649128204cce5e8b\` ON \`user_languages\``);
        await queryRunner.query(`DROP TABLE \`user_languages\``);
        await queryRunner.query(`DROP INDEX \`IDX_f635c6e4d9fb949a9f62c75053\` ON \`user_interests\``);
        await queryRunner.query(`DROP TABLE \`user_interests\``);
        await queryRunner.query(`DROP INDEX \`IDX_f0688ac9a0d2f9ed02650a394d\` ON \`reports\``);
        await queryRunner.query(`DROP TABLE \`reports\``);
        await queryRunner.query(`DROP INDEX \`IDX_a7838d2ba25be1342091b6695f\` ON \`refresh_tokens\``);
        await queryRunner.query(`DROP INDEX \`IDX_3ddc983c5f7bcf132fd8732c3f\` ON \`refresh_tokens\``);
        await queryRunner.query(`DROP TABLE \`refresh_tokens\``);
        await queryRunner.query(`DROP TABLE \`profiles\``);
        await queryRunner.query(`DROP INDEX \`IDX_2d0db4cfecdbb9cbb30894ba5e\` ON \`messages\``);
        await queryRunner.query(`DROP TABLE \`messages\``);
        await queryRunner.query(`DROP INDEX \`IDX_c4e1d80573e77273ba24c83d6d\` ON \`matches\``);
        await queryRunner.query(`DROP INDEX \`IDX_aafb9a58987255601ad58e5a18\` ON \`matches\``);
        await queryRunner.query(`DROP TABLE \`matches\``);
        await queryRunner.query(`DROP INDEX \`IDX_616348777087f88bb8cb743e60\` ON \`interests\``);
        await queryRunner.query(`DROP TABLE \`interests\``);
        await queryRunner.query(`DROP INDEX \`IDX_0ed7fd9e4add495d7c896c27f4\` ON \`github_repos\``);
        await queryRunner.query(`DROP TABLE \`github_repos\``);
        await queryRunner.query(`DROP INDEX \`IDX_3502ad24fa04650031b02655ef\` ON \`card_reactions\``);
        await queryRunner.query(`DROP INDEX \`IDX_dd89c9b1bc0d2a110cf3722911\` ON \`card_reactions\``);
        await queryRunner.query(`DROP TABLE \`card_reactions\``);
        await queryRunner.query(`DROP INDEX \`IDX_806f6a5d38d031cdd868fd5e37\` ON \`blocks\``);
        await queryRunner.query(`DROP INDEX \`IDX_8aa6c887bed61ad10829450f2f\` ON \`blocks\``);
        await queryRunner.query(`DROP TABLE \`blocks\``);
        await queryRunner.query(`DROP INDEX \`IDX_09a2296ade1053a0cc4080bda4\` ON \`users\``);
        await queryRunner.query(`DROP TABLE \`users\``);
    }

}
