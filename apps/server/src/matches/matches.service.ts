import { Injectable } from '@nestjs/common'
import { EventEmitter2 } from '@nestjs/event-emitter'
import { InjectRepository } from '@nestjs/typeorm'
import { type EntityManager, In, Repository } from 'typeorm'

import { CardsService } from '../cards/cards.service'
import { ApiException } from '../common/api.exception'
import { Clock } from '../common/clock'
import type { IMatchDetailResponse, IMatchSummaryResponse } from '../common/contract.interface'
import { MATCH_CLOSED_EVENT, MATCH_CREATED_EVENT } from '../common/event.constant'
import { GithubRepo } from '../database/entities/githubRepo.entity'
import { Match } from '../database/entities/match.entity'
import { Message } from '../database/entities/message.entity'
import { Profile } from '../database/entities/profile.entity'
import { MATCH_NOT_FOUND_MESSAGE } from './matches.constant'
import { getPartnerId, sortUserPair, toMatchEvent, toMatchPartnerResponse, toMatchRepoResponse, toMessageResponse } from './matches.util'

interface IMessageStatsRow {
  matchId: number
  lastMessageId: number | string
  unreadCount: number | string
}

interface IMessageStats {
  lastMessage: Message | null
  unreadCount: number
}

const getLastActivityTime = (match: Match): number => (match.lastMessageAt ?? match.createdAt).getTime()

@Injectable()
export class MatchesService {
  constructor(
    @InjectRepository(Match) private readonly matchRepository: Repository<Match>,
    @InjectRepository(Message) private readonly messageRepository: Repository<Message>,
    @InjectRepository(Profile) private readonly profileRepository: Repository<Profile>,
    @InjectRepository(GithubRepo) private readonly githubRepoRepository: Repository<GithubRepo>,
    private readonly cardsService: CardsService,
    private readonly eventEmitter: EventEmitter2,
    private readonly clock: Clock
  ) {}

  async getActiveMatchForUser(matchId: number, userId: number): Promise<Match> {
    const match = await this.matchRepository.findOne({ where: { id: matchId, status: 'active' } })
    if (!match || (match.userAId !== userId && match.userBId !== userId)) throw new ApiException('NOT_FOUND', MATCH_NOT_FOUND_MESSAGE)

    return match
  }

  async closeMatch(matchId: number, userId: number): Promise<void> {
    const match = await this.getActiveMatchForUser(matchId, userId)
    await this.close(match)
  }

  async closeBetween(userIdA: number, userIdB: number): Promise<void> {
    const [userAId, userBId] = sortUserPair(userIdA, userIdB)
    const match = await this.matchRepository.findOne({ where: { userAId, userBId, status: 'active' } })
    if (!match) return

    await this.close(match)
  }

  async closeAllForUser(userId: number): Promise<void> {
    const matches = await this.findActiveForUser(userId)
    for (const match of matches) {
      await this.close(match)
    }
  }

  async createInTransaction(manager: EntityManager, userIdA: number, userIdB: number): Promise<Match> {
    const [userAId, userBId] = sortUserPair(userIdA, userIdB)
    return manager.save(manager.create(Match, { userAId, userBId, status: 'active', lastMessageAt: null, closedAt: null }))
  }

  announceCreated(match: Match): void {
    this.eventEmitter.emit(MATCH_CREATED_EVENT, toMatchEvent(match))
  }

  async listForUser(userId: number): Promise<IMatchSummaryResponse[]> {
    const matches = await this.findActiveForUser(userId)
    if (matches.length === 0) return []

    const [partners, statsByMatchId] = await Promise.all([
      this.profileRepository.find({ where: { userId: In(matches.map(match => getPartnerId(match, userId))) }, relations: { user: true } }),
      this.findMessageStats(
        matches.map(match => match.id),
        userId
      ),
    ])
    const partnerByUserId = new Map(partners.map(partner => [partner.userId, partner]))

    return matches
      .toSorted((first, second) => getLastActivityTime(second) - getLastActivityTime(first) || second.id - first.id)
      .flatMap(match => {
        const partner = partnerByUserId.get(getPartnerId(match, userId))
        if (!partner) return []

        const stats = statsByMatchId.get(match.id)
        return [
          {
            id: match.id,
            partner: toMatchPartnerResponse(partner),
            lastMessage: stats?.lastMessage ? toMessageResponse(stats.lastMessage) : null,
            unreadCount: stats?.unreadCount ?? 0,
            createdAt: match.createdAt.toISOString(),
          },
        ]
      })
  }

  async getDetail(matchId: number, userId: number): Promise<IMatchDetailResponse> {
    const match = await this.getActiveMatchForUser(matchId, userId)
    const partnerId = getPartnerId(match, userId)
    const [partner, cards, pinnedRepos] = await Promise.all([
      this.profileRepository.findOne({ where: { userId: partnerId }, relations: { user: true } }),
      this.cardsService.buildCards(userId, [partnerId]),
      this.githubRepoRepository.find({ where: { userId: partnerId, isPinned: true }, order: { pinnedOrder: 'ASC' } }),
    ])
    const card = cards[0]
    if (!partner || !card) throw new ApiException('NOT_FOUND', MATCH_NOT_FOUND_MESSAGE)

    return {
      id: match.id,
      partner: toMatchPartnerResponse(partner),
      card,
      pinnedRepos: pinnedRepos.map(toMatchRepoResponse),
      createdAt: match.createdAt.toISOString(),
    }
  }

  private findActiveForUser(userId: number): Promise<Match[]> {
    return this.matchRepository.find({
      where: [
        { userAId: userId, status: 'active' },
        { userBId: userId, status: 'active' },
      ],
    })
  }

  private async close(match: Match): Promise<void> {
    // 해제·차단·계정 삭제가 겹쳐도 실제로 닫은 요청만 이벤트를 내도록 활성 조건을 다시 걺
    const result = await this.matchRepository.update({ id: match.id, status: 'active' }, { status: 'closed', closedAt: this.clock.now() })
    if (!result.affected) return

    this.eventEmitter.emit(MATCH_CLOSED_EVENT, toMatchEvent(match))
  }

  private async findMessageStats(matchIds: number[], userId: number): Promise<Map<number, IMessageStats>> {
    const rows = await this.messageRepository
      .createQueryBuilder('message')
      .select('message.matchId', 'matchId')
      .addSelect('MAX(message.id)', 'lastMessageId')
      .addSelect('SUM(CASE WHEN message.senderId != :userId AND message.readAt IS NULL THEN 1 ELSE 0 END)', 'unreadCount')
      .where('message.matchId IN (:...matchIds)', { matchIds })
      .setParameter('userId', userId)
      .groupBy('message.matchId')
      .getRawMany<IMessageStatsRow>()
    if (rows.length === 0) return new Map()

    const lastMessages = await this.messageRepository.find({ where: { id: In(rows.map(row => Number(row.lastMessageId))) } })
    const lastMessageById = new Map(lastMessages.map(message => [message.id, message]))

    return new Map(
      rows.map(row => [
        Number(row.matchId),
        { lastMessage: lastMessageById.get(Number(row.lastMessageId)) ?? null, unreadCount: Number(row.unreadCount) },
      ])
    )
  }
}
