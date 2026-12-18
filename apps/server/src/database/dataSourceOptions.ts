import { join } from 'node:path'
import type { DataSourceOptions } from 'typeorm'

import type { Env } from '../config/env'
import { ENTITIES } from './entities'
import { SnakeNamingStrategy } from './snakeNaming.strategy'

type TDatabaseEnv = Pick<Env, 'NODE_ENV' | 'DB_HOST' | 'DB_PORT' | 'DB_USERNAME' | 'DB_PASSWORD' | 'DB_NAME'>

export const createDataSourceOptions = (env: TDatabaseEnv): DataSourceOptions => ({
  type: 'mysql',
  host: env.DB_HOST,
  port: env.DB_PORT,
  username: env.DB_USERNAME,
  password: env.DB_PASSWORD,
  database: env.DB_NAME,
  charset: 'utf8mb4',
  timezone: 'Z',
  entities: ENTITIES,
  migrations: [join(__dirname, 'migrations', '*.{ts,js}')],
  migrationsRun: env.NODE_ENV === 'test',
  synchronize: false,
  namingStrategy: new SnakeNamingStrategy(),
})
