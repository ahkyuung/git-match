import 'reflect-metadata'

import { join } from 'node:path'
import { DataSource, In } from 'typeorm'

import { validateEnv } from '../config/env'
import { createDataSourceOptions } from '../database/dataSourceOptions'
import { GithubRepo } from '../database/entities/githubRepo.entity'
import { Interest } from '../database/entities/interest.entity'
import { Profile } from '../database/entities/profile.entity'
import { User } from '../database/entities/user.entity'
import { UserInterest } from '../database/entities/userInterest.entity'
import { UserLanguage } from '../database/entities/userLanguage.entity'
import { SEED_FORBIDDEN_MESSAGE } from './ops.constant'
import { buildSeedUsers, type ISeedUser } from './seed.util'

const seedUser = async (dataSource: DataSource, seed: ISeedUser): Promise<void> => {
  await dataSource.transaction(async manager => {
    const fields = { githubLogin: seed.githubLogin, avatarUrl: seed.avatarUrl, githubTokenEncrypted: null, status: 'active' } as const
    const existing = await manager.findOne(User, { where: { githubId: seed.githubId }, select: { id: true } })
    // upsert는 이미 있는 행을 갱신할 때 생성된 id를 못 받아 실패하므로 조회 뒤 갈라서 처리함
    const user = existing ?? (await manager.save(manager.create(User, { githubId: seed.githubId, lastSyncedAt: null, ...fields })))
    if (existing) await manager.update(User, { id: existing.id }, fields)

    await manager.upsert(Profile, { userId: user.id, ...seed.profile }, ['userId'])

    // 다시 실행해도 같은 상태가 되도록 자식 행은 지우고 새로 넣음
    await manager.delete(UserLanguage, { userId: user.id })
    await manager.insert(
      UserLanguage,
      seed.languages.map(language => ({
        userId: user.id,
        name: language.name,
        bytes: String(language.bytes),
        percentage: language.percentage.toFixed(2),
      }))
    )

    await manager.delete(GithubRepo, { userId: user.id })
    await manager.insert(
      GithubRepo,
      seed.repos.map(repo => ({
        userId: user.id,
        githubRepoId: repo.githubRepoId,
        name: repo.name,
        description: null,
        url: `https://github.com/${seed.githubLogin}/${repo.name}`,
        primaryLanguage: repo.primaryLanguage,
        stars: repo.stars,
        pushedAt: null,
        isPinned: repo.isPinned,
        pinnedOrder: repo.pinnedOrder,
      }))
    )

    await manager.delete(UserInterest, { userId: user.id })
    await manager
      .createQueryBuilder()
      .insert()
      .into(Interest)
      .values(seed.interests.map(name => ({ name })))
      .orIgnore()
      .execute()
    const interests = await manager.find(Interest, { where: { name: In(seed.interests) } })
    await manager.insert(
      UserInterest,
      interests.map(interest => ({ userId: user.id, interestId: interest.id }))
    )
  })
}

const run = async (): Promise<void> => {
  process.loadEnvFile(join(__dirname, '..', '..', '.env'))
  const env = validateEnv(process.env)
  if (env.NODE_ENV === 'production') throw new Error(SEED_FORBIDDEN_MESSAGE)

  const dataSource = await new DataSource(createDataSourceOptions(env)).initialize()
  try {
    const seeds = buildSeedUsers()
    for (const seed of seeds) await seedUser(dataSource, seed)
    console.log(`시드 완료: 사용자 ${seeds.length}명 (DB: ${env.DB_NAME})`)
  } finally {
    await dataSource.destroy()
  }
}

if (require.main === module) {
  run().catch(error => {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  })
}
