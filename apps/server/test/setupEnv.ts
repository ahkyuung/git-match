import { join } from 'node:path'

import { TEST_ENV } from './testEnv.constant'

process.env.NODE_ENV = TEST_ENV.NODE_ENV
// 여러 e2e 실행이 같은 DB를 동시에 비우지 않게 실행마다 DB 이름을 바꿀 수 있게 함
process.env.DB_NAME = process.env.E2E_DB_NAME ?? TEST_ENV.DB_NAME
process.env.JWT_ACCESS_SECRET = TEST_ENV.JWT_ACCESS_SECRET
process.env.TOKEN_ENCRYPTION_KEY = TEST_ENV.TOKEN_ENCRYPTION_KEY
process.env.GITHUB_CLIENT_ID = TEST_ENV.GITHUB_CLIENT_ID
process.env.GITHUB_CLIENT_SECRET = TEST_ENV.GITHUB_CLIENT_SECRET
process.env.GITHUB_CALLBACK_URL = TEST_ENV.GITHUB_CALLBACK_URL
process.env.WEB_ORIGIN = TEST_ENV.WEB_ORIGIN
process.env.ENABLE_DEV_LOGIN = TEST_ENV.ENABLE_DEV_LOGIN
process.env.THROTTLE_ENABLED = TEST_ENV.THROTTLE_ENABLED

// 이미 있는 값은 덮어쓰지 않으므로 DB 접속 정보만 로컬 설정에서 채워짐
try {
  process.loadEnvFile(join(__dirname, '..', '.env'))
} catch {
  // 로컬 설정 파일이 없으면 기본 접속 정보를 씀
}
