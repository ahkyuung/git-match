import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { DataSource, type EntityManager, In, Repository } from 'typeorm'

import { ApiException } from '../common/api.exception'
import type { IBlockResponse } from '../common/contract.interface'
import { Block } from '../database/entities/block.entity'
import { Profile } from '../database/entities/profile.entity'
import { MatchesService } from '../matches/matches.service'
import { BLOCK_TARGET_NOT_FOUND_MESSAGE } from './blocks.constant'
import { toBlockResponse } from './blocks.util'
import { lockUsersInOrder } from './userLock.util'

@Injectable()
export class BlocksService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Block) private readonly blockRepository: Repository<Block>,
    @InjectRepository(Profile) private readonly profileRepository: Repository<Profile>,
    private readonly matchesService: MatchesService
  ) {}

  async block(blockerId: number, blockedId: number): Promise<void> {
    if (blockerId === blockedId) throw new ApiException('INVALID_INPUT', '자기 자신은 차단할 수 없습니다')

    // 잠금보다 앞선 조회가 생겨도 먼저 끝난 같은 차단 요청의 행을 보도록 스냅샷을 문장마다 새로 잡음
    await this.dataSource.transaction('READ COMMITTED', manager => this.saveBlock(manager, blockerId, blockedId))
    // 차단과 겹친 좋아요가 먼저 커밋해 만든 매칭까지 닫으려면 차단이 커밋된 뒤에 찾아야 함. 지난번에 닫다 실패했을 수 있어 이미 차단한 상대여도 다시 닫음
    await this.matchesService.closeBetween(blockerId, blockedId)
  }

  async unblock(blockerId: number, blockedId: number): Promise<void> {
    await this.blockRepository.delete({ blockerId, blockedId })
  }

  async list(blockerId: number): Promise<IBlockResponse[]> {
    const blocks = await this.blockRepository.find({ where: { blockerId }, order: { createdAt: 'DESC', id: 'DESC' } })
    if (blocks.length === 0) return []

    const profiles = await this.profileRepository.find({
      where: { userId: In(blocks.map(block => block.blockedId)) },
      select: { userId: true, displayName: true },
    })
    const displayNameByUserId = new Map(profiles.map(profile => [profile.userId, profile.displayName]))

    return blocks.flatMap(block => {
      const displayName = displayNameByUserId.get(block.blockedId)
      return displayName === undefined ? [] : [toBlockResponse(block, displayName)]
    })
  }

  private async saveBlock(manager: EntityManager, blockerId: number, blockedId: number): Promise<void> {
    const users = await lockUsersInOrder(manager, [blockerId, blockedId])
    if (!users.has(blockerId)) throw new ApiException('UNAUTHORIZED', '로그인이 필요합니다')
    if (users.get(blockedId)?.status !== 'active') throw new ApiException('NOT_FOUND', BLOCK_TARGET_NOT_FOUND_MESSAGE)

    const isBlocked = await manager.existsBy(Block, { blockerId, blockedId })
    if (isBlocked) return

    await manager.insert(Block, { blockerId, blockedId })
  }
}
