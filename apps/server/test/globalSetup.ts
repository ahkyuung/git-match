import './setupEnv'

import { createDatabases } from '../src/database/createDatabases'
import { TEST_DB_NAME } from '../src/database/database.constant'

export default async (): Promise<void> => {
  await createDatabases([process.env.DB_NAME ?? TEST_DB_NAME])
}
