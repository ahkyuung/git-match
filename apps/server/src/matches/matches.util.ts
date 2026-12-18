import type { IMatchPartnerResponse, IMessageResponse, IRepoResponse } from '../common/contract.interface'
import type { IMatchEvent } from '../common/event.constant'
import type { GithubRepo } from '../database/entities/githubRepo.entity'
import type { Match } from '../database/entities/match.entity'
import type { Message } from '../database/entities/message.entity'
import type { Profile } from '../database/entities/profile.entity'

export const sortUserPair = (userIdA: number, userIdB: number): [number, number] => (userIdA < userIdB ? [userIdA, userIdB] : [userIdB, userIdA])

export const getPartnerId = (match: Match, userId: number): number => (match.userAId === userId ? match.userBId : match.userAId)

export const toMatchEvent = (match: Match): IMatchEvent => ({ matchId: match.id, userIds: [match.userAId, match.userBId] })

export const toMatchPartnerResponse = (profile: Profile): IMatchPartnerResponse => ({
  userId: profile.userId,
  displayName: profile.displayName,
  avatarUrl: profile.user.avatarUrl,
  githubLogin: profile.user.githubLogin,
})

export const toMessageResponse = (message: Message): IMessageResponse => ({
  id: message.id,
  matchId: message.matchId,
  senderId: message.senderId,
  content: message.content,
  createdAt: message.createdAt.toISOString(),
  readAt: message.readAt ? message.readAt.toISOString() : null,
})

export const toMatchRepoResponse = (repo: GithubRepo): IRepoResponse => ({
  id: repo.id,
  name: repo.name,
  description: repo.description,
  url: repo.url,
  primaryLanguage: repo.primaryLanguage,
  stars: repo.stars,
  isPinned: repo.isPinned,
})
