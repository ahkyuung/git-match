import { VALID_RAW } from '../../test/constants/config.constant'
import { TEST_ENV } from '../../test/testEnv.constant'
import { validateEnv } from './env'

describe('validateEnv', () => {
  it('필수 값만 주면 나머지는 로컬 기본값으로 채운다', () => {
    const env = validateEnv(VALID_RAW)

    expect(env.PORT).toBe(3000)
    expect(env.DB_NAME).toBe('git_match_dev')
    expect(env.WEB_ORIGIN).toBe(TEST_ENV.WEB_ORIGIN)
    expect(env.ENABLE_DEV_LOGIN).toBe(false)
    expect(env.THROTTLE_ENABLED).toBe(true)
  })

  it('문자열로 온 숫자와 불리언이면 타입을 바꿔 준다', () => {
    const env = validateEnv({ ...VALID_RAW, PORT: '4000', DB_PORT: '3307', ENABLE_DEV_LOGIN: 'true' })

    expect(env.PORT).toBe(4000)
    expect(env.DB_PORT).toBe(3307)
    expect(env.ENABLE_DEV_LOGIN).toBe(true)
  })

  it('JWT 비밀 값이 32자보다 짧으면 변수 이름을 담아 던진다', () => {
    expect(() => validateEnv({ ...VALID_RAW, JWT_ACCESS_SECRET: 'short' })).toThrow('JWT_ACCESS_SECRET')
  })

  it('암호화 키가 없으면 값은 드러내지 않고 변수 이름만 담아 던진다', () => {
    expect(() => validateEnv({ JWT_ACCESS_SECRET: TEST_ENV.JWT_ACCESS_SECRET })).toThrow('TOKEN_ENCRYPTION_KEY')
  })

  it('모르는 NODE_ENV이면 던진다', () => {
    expect(() => validateEnv({ ...VALID_RAW, NODE_ENV: 'staging' })).toThrow('NODE_ENV')
  })

  it('THROTTLE_ENABLED를 문자열 false로 주면 끈다', () => {
    expect(validateEnv({ ...VALID_RAW, THROTTLE_ENABLED: 'false' }).THROTTLE_ENABLED).toBe(false)
  })

  it('운영에서 ENABLE_DEV_LOGIN을 켜면 변수 이름을 담아 던진다', () => {
    expect(() => validateEnv({ ...VALID_RAW, NODE_ENV: 'production', ENABLE_DEV_LOGIN: 'true' })).toThrow('ENABLE_DEV_LOGIN')
  })

  it('운영에서 ENABLE_DEV_LOGIN이 꺼져 있으면 통과한다', () => {
    expect(validateEnv({ ...VALID_RAW, NODE_ENV: 'production' }).NODE_ENV).toBe('production')
  })
})
