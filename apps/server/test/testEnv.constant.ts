import { TEST_DB_NAME } from '../src/database/database.constant'

export const TEST_ENV = {
  NODE_ENV: 'test',
  WEB_ORIGIN: 'http://localhost:5173',
  DB_NAME: TEST_DB_NAME,
  JWT_ACCESS_SECRET: 'e2e-access-secret-'.padEnd(32, 'x'),
  TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
  GITHUB_CLIENT_ID: 'e2e-client-id',
  GITHUB_CLIENT_SECRET: 'e2e-client-secret',
  GITHUB_CALLBACK_URL: 'http://localhost:3000/api/auth/github/callback',
  ENABLE_DEV_LOGIN: 'false',
  THROTTLE_ENABLED: 'false',
} as const
