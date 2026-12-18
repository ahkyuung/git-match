import 'reflect-metadata'

import { join } from 'node:path'
import { DataSource } from 'typeorm'

import { validateEnv } from '../config/env'
import { createDataSourceOptions } from './dataSourceOptions'

process.loadEnvFile(join(__dirname, '..', '..', '.env'))

export default new DataSource(createDataSourceOptions(validateEnv(process.env)))
