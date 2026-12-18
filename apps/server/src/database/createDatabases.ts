import { join } from 'node:path'
import { createConnection } from 'mysql2/promise'

import { validateEnv } from '../config/env'
import { DB_NAME_PATTERN, TEST_DB_NAME } from './database.constant'

export const createDatabases = async (names: string[]): Promise<void> => {
  const env = validateEnv(process.env)
  const connection = await createConnection({ host: env.DB_HOST, port: env.DB_PORT, user: env.DB_USERNAME, password: env.DB_PASSWORD })
  try {
    for (const name of names) {
      if (!DB_NAME_PATTERN.test(name)) throw new Error(`DB 이름에 쓸 수 없는 글자가 있습니다: ${name}`)
      await connection.query(`CREATE DATABASE IF NOT EXISTS \`${name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`)
    }
  } finally {
    await connection.end()
  }
}

if (require.main === module) {
  process.loadEnvFile(join(__dirname, '..', '..', '.env'))
  const devName = validateEnv(process.env).DB_NAME
  createDatabases([devName, TEST_DB_NAME])
    .then(() => console.log(`DB 준비 완료: ${devName}, ${TEST_DB_NAME}`))
    .catch(error => {
      console.error(error)
      process.exit(1)
    })
}
