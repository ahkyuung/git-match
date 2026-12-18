import { MS_PER_MINUTE } from '../../src/common/time.constant'
export const USER_ID = 7
export const NOW = new Date('2026-10-04T03:00:00.000Z')

export const GITHUB_TOKEN = 'gho_e2e_token'
export const ELEVEN_MINUTES_MS = 11 * MS_PER_MINUTE
export const CONCURRENT_USER_COUNT = 6
export const CONCURRENT_ROUND_COUNT = 5
/** last_synced_at 컬럼이 초 단위라 저장할 때 반올림됨 */
export const STORED_TIME_TOLERANCE_MS = 1000
