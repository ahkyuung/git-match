import { OAUTH_STATE_COOKIE } from '../../src/auth/auth.constant'
import { MS_PER_SECOND } from '../../src/common/time.constant'

// refresh_tokens의 시각 컬럼이 초 단위라 밀리초가 0인 시각에서 시작해야 반올림으로 경계가 흔들리지 않음
export const NOW = new Date('2026-10-04T00:00:00.000Z')
export const FOURTEEN_DAYS_MS = 14 * 24 * 60 * 60 * MS_PER_SECOND
export const DAY_MS = 24 * 60 * 60 * MS_PER_SECOND

export const GITHUB_TOKEN = 'gho_raw-token'
export const GITHUB_USER = { id: '583231', login: 'octocat', avatarUrl: 'https://avatars.githubusercontent.com/u/583231' }

export const STATE = 'a'.repeat(64)
export const STATE_COOKIE = `${OAUTH_STATE_COOKIE}=${STATE}`
