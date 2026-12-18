import { API_PREFIX } from '../common/app.constant'
import { MS_PER_MINUTE } from '../common/time.constant'

export const THROTTLE_GLOBAL_LIMIT = 100
export const THROTTLE_AUTH_LIMIT = 10
export const THROTTLE_TTL_MS = MS_PER_MINUTE
export const THROTTLER_GLOBAL = 'global'
export const THROTTLER_AUTH = 'auth'
export const THROTTLE_AUTH_PATH_PREFIX = `/${API_PREFIX}/auth/`

export const RATE_LIMITED_MESSAGE = '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요'

export const SWAGGER_PATH = `${API_PREFIX}/docs`
export const SWAGGER_AUTH_NAME = 'cookie'
export const SWAGGER_TITLE = 'git-match API'
export const SWAGGER_VERSION = '0.0.1'

export const RESYNC_CRON = '0 0 4 * * *'
export const RESYNC_TIME_ZONE = 'Asia/Seoul'

export const DEV_LOGIN_NOT_FOUND_MESSAGE = '사용자를 찾을 수 없습니다'

export const SEED_USER_COUNT = 30
export const SEED_GITHUB_ID_START = 9_000_000_000
export const SEED_LOGIN_PREFIX = 'seed-user-'
export const SEED_BIRTH_YEAR_START = 1985
export const SEED_BIRTH_YEAR_SPAN = 16
export const SEED_AGE_MIN = 22
export const SEED_AGE_MAX = 45
export const SEED_REGION_COUNT = 4
export const SEED_SAME_REGION_EVERY = 7
export const SEED_REPO_COUNT = 4
export const SEED_PINNED_COUNT = 3
export const SEED_INTEREST_COUNT = 3
export const SEED_LANGUAGES = ['TypeScript', 'Python', 'Go', 'Rust', 'Java', 'Kotlin', 'C++'] as const
export const SEED_INTERESTS = ['커피', '등산', '독서', '러닝', '영화', '보드게임', '요리', '사진'] as const
export const SEED_FORBIDDEN_MESSAGE = '운영 환경에서는 시드를 실행할 수 없습니다'
