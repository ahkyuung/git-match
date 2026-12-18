import { Injectable } from '@nestjs/common'
import { DataSource, type EntityManager } from 'typeorm'

import { ApiException } from '../common/api.exception'
import type { IReactionResponse } from '../common/contract.interface'
import type { TReactionType } from '../common/domain.constant'
import { Block } from '../database/entities/block.entity'
import { CardReaction } from '../database/entities/cardReaction.entity'
import type { Match } from '../database/entities/match.entity'
import { User } from '../database/entities/user.entity'
import { MatchesService } from '../matches/matches.service'
import { TARGET_NOT_FOUND_MESSAGE } from './reactions.constant'

@Injectable()
export class ReactionsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly matchesService: MatchesService
  ) {}

  async react(actorId: number, targetId: number, type: TReactionType): Promise<IReactionResponse> {
    if (actorId === targetId) throw new ApiException('INVALID_INPUT', '자기 자신에게는 반응할 수 없습니다')

    // 기본 격리 수준에서는 잠금보다 앞선 조회가 하나라도 생기면 스냅샷이 굳어 먼저 끝난 상대 요청의 좋아요를 못 봄. 쿼리 순서에 기대지 않게 함
    const match = await this.dataSource.transaction('READ COMMITTED', manager => this.saveReaction(manager, actorId, targetId, type))
    if (!match) return { isMatched: false, matchId: null }

    this.matchesService.announceCreated(match)
    return { isMatched: true, matchId: match.id }
  }

  private async saveReaction(manager: EntityManager, actorId: number, targetId: number, type: TReactionType): Promise<Match | null> {
    const users = await this.lockUsers(manager, [actorId, targetId])
    if (!users.has(actorId)) throw new ApiException('UNAUTHORIZED', '로그인이 필요합니다')
    if (users.get(targetId)?.status !== 'active') throw new ApiException('NOT_FOUND', TARGET_NOT_FOUND_MESSAGE)

    const isBlocked = await manager.existsBy(Block, [
      { blockerId: actorId, blockedId: targetId },
      { blockerId: targetId, blockedId: actorId },
    ])
    if (isBlocked) throw new ApiException('NOT_FOUND', TARGET_NOT_FOUND_MESSAGE)

    const hasReacted = await manager.existsBy(CardReaction, { actorId, targetId })
    if (hasReacted) throw new ApiException('CONFLICT', '이미 반응한 상대입니다')

    await manager.insert(CardReaction, { actorId, targetId, type })
    if (type !== 'like') return null

    const isLikedBack = await manager.existsBy(CardReaction, { actorId: targetId, targetId: actorId, type: 'like' })
    if (!isLikedBack) return null

    return this.matchesService.createInTransaction(manager, actorId, targetId)
  }

  private async lockUsers(manager: EntityManager, userIds: number[]): Promise<Map<number, User>> {
    const users = new Map<number, User>()
    // 서로 동시에 누른 두 요청이 같은 순서로 잠가야 교착 없이 한 줄로 처리됨. 한 번의 IN 조회는 잠금 순서를 보장하지 않아 한 행씩 잠금
    for (const id of userIds.toSorted((first, second) => first - second)) {
      const user = await manager.findOne(User, { where: { id }, select: { id: true, status: true }, lock: { mode: 'pessimistic_write' } })
      if (user) users.set(id, user)
    }

    return users
  }
}
