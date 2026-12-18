import type { INestApplication } from '@nestjs/common'
import { DataSource } from 'typeorm'

import { AccessTokenService } from '../src/auth/accessToken.service'
import { ACCESS_TOKEN_COOKIE } from '../src/auth/auth.constant'
import { Profile } from '../src/database/entities/profile.entity'
import { User } from '../src/database/entities/user.entity'

let sequence = 0

export const createUser = async (app: INestApplication, overrides: Partial<User> = {}): Promise<User> => {
  sequence += 1
  const repository = app.get(DataSource).getRepository(User)
  return repository.save(
    repository.create({
      githubId: String(100000 + sequence),
      githubLogin: `user${sequence}`,
      avatarUrl: `https://avatars.example.test/u/${sequence}`,
      githubTokenEncrypted: null,
      status: 'onboarding',
      lastSyncedAt: null,
      ...overrides,
    })
  )
}

export const createActiveUser = async (
  app: INestApplication,
  profileOverrides: Partial<Profile> = {},
  userOverrides: Partial<User> = {}
): Promise<User> => {
  const user = await createUser(app, { status: 'active', ...userOverrides })
  const repository = app.get(DataSource).getRepository(Profile)
  await repository.save(
    repository.create({
      userId: user.id,
      displayName: `사용자${user.id}`,
      gender: 'female',
      preferredGenders: ['male', 'female', 'nonbinary'],
      birthYear: 1995,
      region: 'seoul',
      bio: '',
      ageMin: 19,
      ageMax: 99,
      isSameRegionOnly: false,
      ...profileOverrides,
    })
  )
  return user
}

export const authCookie = async (app: INestApplication, userId: number): Promise<string> => {
  const token = await app.get(AccessTokenService).sign(userId)
  return `${ACCESS_TOKEN_COOKIE}=${token}`
}
