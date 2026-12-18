import { isAuthPath, isDevLoginEnabled } from './ops.util'

describe('isDevLoginEnabled', () => {
  it('플래그가 true이고 운영이 아닐 때만 켠다', () => {
    expect(isDevLoginEnabled({ ENABLE_DEV_LOGIN: 'true', NODE_ENV: 'development' })).toBe(true)
    expect(isDevLoginEnabled({ ENABLE_DEV_LOGIN: 'true', NODE_ENV: 'test' })).toBe(true)
    expect(isDevLoginEnabled({ ENABLE_DEV_LOGIN: 'true' })).toBe(true)
  })

  it('운영에서는 플래그가 true여도 끈다', () => {
    expect(isDevLoginEnabled({ ENABLE_DEV_LOGIN: 'true', NODE_ENV: 'production' })).toBe(false)
  })

  it('플래그가 없거나 true가 아니면 끈다', () => {
    expect(isDevLoginEnabled({ NODE_ENV: 'development' })).toBe(false)
    expect(isDevLoginEnabled({ ENABLE_DEV_LOGIN: 'false', NODE_ENV: 'development' })).toBe(false)
    expect(isDevLoginEnabled({ ENABLE_DEV_LOGIN: '1', NODE_ENV: 'development' })).toBe(false)
  })
})

describe('isAuthPath', () => {
  it('/api/auth/ 아래 경로만 인증 경로로 본다', () => {
    expect(isAuthPath('/api/auth/refresh')).toBe(true)
    expect(isAuthPath('/api/auth/github/callback')).toBe(true)
    expect(isAuthPath('/api/authors')).toBe(false)
    expect(isAuthPath('/api/users/me')).toBe(false)
  })

  it('대소문자를 바꾼 경로도 인증 경로로 본다', () => {
    expect(isAuthPath('/API/AUTH/refresh')).toBe(true)
    expect(isAuthPath('/api/Auth/github')).toBe(true)
  })
})
