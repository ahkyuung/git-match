import { THROTTLE_AUTH_PATH_PREFIX } from './ops.constant'

export const isDevLoginEnabled = (env: Record<string, string | undefined>): boolean =>
  env.ENABLE_DEV_LOGIN === 'true' && env.NODE_ENV !== 'production'

// Express는 경로의 대소문자를 구분하지 않으므로 소문자로 맞춰 비교해야 /API/AUTH 로 제한을 피하지 못함
export const isAuthPath = (path: string): boolean => path.toLowerCase().startsWith(THROTTLE_AUTH_PATH_PREFIX)
