import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { DataSource, In, Repository } from 'typeorm'

import { ApiException } from '../common/api.exception'
import { INTEREST_MAX_COUNT, INTEREST_NAME_MAX } from '../common/domain.constant'
import { INVALID_INPUT_MESSAGE } from '../common/error.constant'
import { Interest } from '../database/entities/interest.entity'
import { User } from '../database/entities/user.entity'
import { UserInterest } from '../database/entities/userInterest.entity'
import { countCharacters, escapeLikePattern, normalizeInterestNames } from './interest.util'
import { LIKE_ESCAPE_CHARACTER, SUGGEST_LIMIT } from './interests.constant'

const createNamesError = (message: string): ApiException => new ApiException('INVALID_INPUT', INVALID_INPUT_MESSAGE, [{ path: 'names', message }])

const toValidNames = (names: string[]): string[] => {
  if (names.some(name => name.trim() === '')) throw createNamesError('빈 관심사는 넣을 수 없습니다')

  const normalized = normalizeInterestNames(names)
  if (normalized.some(name => countCharacters(name) > INTEREST_NAME_MAX)) {
    throw createNamesError(`관심사는 ${INTEREST_NAME_MAX}자까지 쓸 수 있습니다`)
  }
  if (normalized.length > INTEREST_MAX_COUNT) throw createNamesError(`관심사는 ${INTEREST_MAX_COUNT}개까지 고를 수 있습니다`)

  return normalized
}

@Injectable()
export class InterestsService {
  constructor(
    @InjectRepository(Interest) private readonly interestRepository: Repository<Interest>,
    @InjectRepository(UserInterest) private readonly userInterestRepository: Repository<UserInterest>,
    private readonly dataSource: DataSource
  ) {}

  async replaceForUser(userId: number, names: string[]): Promise<string[]> {
    const interestIds = await this.findOrCreateIds(toValidNames(names))

    // 기본 격리 수준에서는 지울 행이 없는 삭제가 범위(gap) 잠금을 잡아, 여러 사용자가 동시에 저장하면 서로의 삽입을 막고 교착됨
    await this.dataSource.transaction('READ COMMITTED', async manager => {
      // 같은 사용자의 교체가 겹치면 삭제와 삽입이 섞여 PK 중복이 나므로 사용자 행 잠금으로 줄을 세움
      const user = await manager.findOne(User, { where: { id: userId }, select: { id: true }, lock: { mode: 'pessimistic_write' } })
      if (!user) throw new ApiException('UNAUTHORIZED', '로그인이 필요합니다')

      await manager.delete(UserInterest, { userId })
      if (interestIds.length > 0) {
        await manager.insert(
          UserInterest,
          interestIds.map(interestId => ({ userId, interestId }))
        )
      }
    })

    return this.findNamesForUser(userId)
  }

  async findNamesForUser(userId: number): Promise<string[]> {
    const userInterests = await this.userInterestRepository.find({
      where: { userId },
      relations: { interest: true },
      order: { interest: { name: 'ASC' } },
    })
    return userInterests.map(userInterest => userInterest.interest.name)
  }

  async suggest(query: string): Promise<string[]> {
    const prefix = query.normalize('NFC').trim().toLowerCase()
    if (countCharacters(prefix) > INTEREST_NAME_MAX) return []

    // 쓰는 사람이 없는 이름은 제안하지 않으려고 연결 테이블과 안쪽 조인함
    const builder = this.interestRepository
      .createQueryBuilder('interest')
      .innerJoin(UserInterest, 'userInterest', 'userInterest.interestId = interest.id')
      .select('interest.name', 'name')
      .addSelect('COUNT(*)', 'userCount')
      .groupBy('interest.id')
      .orderBy('userCount', 'DESC')
      .addOrderBy('interest.name', 'ASC')
      .limit(SUGGEST_LIMIT)
    if (prefix !== '') {
      builder.where(`interest.name LIKE :pattern ESCAPE '${LIKE_ESCAPE_CHARACTER}'`, { pattern: `${escapeLikePattern(prefix)}%` })
    }

    const rows = await builder.getRawMany<{ name: string }>()
    return rows.map(row => row.name)
  }

  private async findOrCreateIds(names: string[]): Promise<number[]> {
    if (names.length === 0) return []

    const existing = await this.interestRepository.find({ where: { name: In(names) } })
    const existingNames = new Set(existing.map(interest => interest.name))
    const missingNames = names.filter(name => !existingNames.has(name))
    if (missingNames.length === 0) return existing.map(interest => interest.id)

    // 교체 트랜잭션 밖에서 한 문장에 한 행씩 넣음: 잠금을 하나만 잡았다 바로 놓으므로
    // 여러 사용자가 같은 새 이름들을 동시에 넣어도 교착이 없고, 겹친 이름은 무시되어 unique 오류가 나지 않음
    for (const name of missingNames) {
      await this.interestRepository.createQueryBuilder().insert().into(Interest).values({ name }).orIgnore().updateEntity(false).execute()
    }

    const created = await this.interestRepository.find({ where: { name: In(names) } })
    return created.map(interest => interest.id)
  }
}
