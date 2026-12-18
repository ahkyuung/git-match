import { plainToInstance, Transform } from 'class-transformer'
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, Min, MinLength, validateSync } from 'class-validator'

import { ENCRYPTION_KEY_BASE64_LENGTH, JWT_SECRET_MIN_LENGTH, NODE_ENVS, type TNodeEnv } from './env.constant'

export class Env {
  @IsIn(NODE_ENVS)
  NODE_ENV: TNodeEnv = 'development'

  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT = 3000

  @IsString()
  WEB_ORIGIN = 'http://localhost:5173'

  @IsString()
  DB_HOST = 'localhost'

  @Transform(({ value }) => Number(value))
  @IsInt()
  DB_PORT = 3306

  @IsString()
  DB_USERNAME = 'root'

  @IsString()
  DB_PASSWORD = ''

  @IsString()
  DB_NAME = 'git_match_dev'

  @IsString()
  @MinLength(JWT_SECRET_MIN_LENGTH)
  JWT_ACCESS_SECRET: string

  @IsString()
  @MinLength(ENCRYPTION_KEY_BASE64_LENGTH)
  TOKEN_ENCRYPTION_KEY: string

  @IsOptional()
  @IsString()
  GITHUB_CLIENT_ID = ''

  @IsOptional()
  @IsString()
  GITHUB_CLIENT_SECRET = ''

  @IsString()
  GITHUB_CALLBACK_URL = 'http://localhost:3000/api/auth/github/callback'

  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  ENABLE_DEV_LOGIN = false

  @Transform(({ value }) => value !== false && value !== 'false')
  @IsBoolean()
  THROTTLE_ENABLED = true
}

export const validateEnv = (raw: Record<string, unknown>): Env => {
  const env = plainToInstance(Env, raw, { exposeDefaultValues: true })
  const errors = validateSync(env, { skipMissingProperties: false })
  if (errors.length > 0) {
    const names = errors.map(error => error.property).join(', ')
    throw new Error(`환경변수가 올바르지 않습니다: ${names}`)
  }
  // 운영에서는 개발용 로그인 라우트가 존재하면 안 되므로 설정 단계에서 막음
  if (env.NODE_ENV === 'production' && env.ENABLE_DEV_LOGIN)
    throw new Error('환경변수가 올바르지 않습니다: ENABLE_DEV_LOGIN은 운영에서 켤 수 없습니다')
  return env
}
