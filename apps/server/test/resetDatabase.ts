import type { INestApplication } from '@nestjs/common'
import { DataSource } from 'typeorm'

export const resetDatabase = async (app: INestApplication): Promise<void> => {
  const dataSource = app.get(DataSource)
  const runner = dataSource.createQueryRunner()
  await runner.connect()
  try {
    // FK 검사 끄기는 연결 단위 설정이라 같은 연결에서 비워야 함
    await runner.query('SET FOREIGN_KEY_CHECKS = 0')
    for (const metadata of dataSource.entityMetadatas) {
      await runner.query(`TRUNCATE TABLE \`${metadata.tableName}\``)
    }
    await runner.query('SET FOREIGN_KEY_CHECKS = 1')
  } finally {
    await runner.release()
  }
}
