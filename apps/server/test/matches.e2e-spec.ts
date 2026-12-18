import type { INestApplication } from '@nestjs/common'
import { EventEmitter2 } from '@nestjs/event-emitter'
import request, { type Response } from 'supertest'
import type { App } from 'supertest/types'
import { DataSource } from 'typeorm'

import type { IMatchSummaryResponse } from '../src/common/contract.interface'
import type { TReactionType } from '../src/common/domain.constant'
import { type IMatchEvent, MATCH_CLOSED_EVENT, MATCH_CREATED_EVENT } from '../src/common/event.constant'
import { Block } from '../src/database/entities/block.entity'
import { CardReaction } from '../src/database/entities/cardReaction.entity'
import { GithubRepo } from '../src/database/entities/githubRepo.entity'
import { Match } from '../src/database/entities/match.entity'
import { Message } from '../src/database/entities/message.entity'
import type { User } from '../src/database/entities/user.entity'
import { MatchesService } from '../src/matches/matches.service'
import { CONCURRENT_PAIR_COUNT } from './constants/matches.constant'
import { createTestApp } from './createTestApp'
import { authCookie, createActiveUser, createUser } from './factories'
import { resetDatabase } from './resetDatabase'

describe('좋아요·매칭 (e2e)', () => {
  let app: INestApplication<App>
  let dataSource: DataSource
  let createdEvents: IMatchEvent[]
  let closedEvents: IMatchEvent[]

  const recordCreated = (event: IMatchEvent): void => {
    createdEvents.push(event)
  }

  const recordClosed = (event: IMatchEvent): void => {
    closedEvents.push(event)
  }

  const react = async (actor: User, targetId: number | string, type: TReactionType): Promise<Response> =>
    request(app.getHttpServer())
      .post(`/api/cards/${targetId}/reactions`)
      .set('Cookie', await authCookie(app, actor.id))
      .send({ type })

  const getAs = async (user: User, path: string): Promise<Response> =>
    request(app.getHttpServer())
      .get(path)
      .set('Cookie', await authCookie(app, user.id))

  const deleteAs = async (user: User, path: string): Promise<Response> =>
    request(app.getHttpServer())
      .delete(path)
      .set('Cookie', await authCookie(app, user.id))

  const likeEachOther = async (first: User, second: User): Promise<number> => {
    await react(first, second.id, 'like')
    const response = await react(second, first.id, 'like')
    return response.body.matchId
  }

  const saveMatch = (first: User, second: User, overrides: Partial<Match> = {}): Promise<Match> => {
    const [userAId, userBId] = first.id < second.id ? [first.id, second.id] : [second.id, first.id]
    return dataSource.getRepository(Match).save({ userAId, userBId, status: 'active', lastMessageAt: null, closedAt: null, ...overrides })
  }

  const saveMessage = (match: Match, sender: User, overrides: Partial<Message> = {}): Promise<Message> =>
    dataSource.getRepository(Message).save({ matchId: match.id, senderId: sender.id, content: '안녕하세요', readAt: null, ...overrides })

  const savePinnedRepo = (owner: User, name: string, pinnedOrder: number): Promise<GithubRepo> =>
    dataSource.getRepository(GithubRepo).save({
      userId: owner.id,
      githubRepoId: `${owner.id}-${name}`,
      name,
      description: null,
      url: `https://github.com/${owner.githubLogin}/${name}`,
      primaryLanguage: 'TypeScript',
      stars: 3,
      pushedAt: null,
      isPinned: true,
      pinnedOrder,
    })

  beforeAll(async () => {
    app = await createTestApp()
    // 동시 요청이 같은 서버로 들어가게 미리 포트를 엶
    await app.listen(0)
    dataSource = app.get(DataSource)
    app.get(EventEmitter2).on(MATCH_CREATED_EVENT, recordCreated)
    app.get(EventEmitter2).on(MATCH_CLOSED_EVENT, recordClosed)
  })

  beforeEach(async () => {
    await resetDatabase(app)
    createdEvents = []
    closedEvents = []
  })

  afterAll(async () => {
    app.get(EventEmitter2).off(MATCH_CREATED_EVENT, recordCreated)
    app.get(EventEmitter2).off(MATCH_CLOSED_EVENT, recordClosed)
    await app.close()
  })

  describe('POST /api/cards/:userId/reactions', () => {
    it('서로 좋아요이면 두 번째 응답이 isMatched: true이고 작은 id가 user_a_id인 매칭이 하나 생긴다', async () => {
      const older = await createActiveUser(app)
      const newer = await createActiveUser(app)

      const first = await react(newer, older.id, 'like')
      const second = await react(older, newer.id, 'like')

      expect(first.status).toBe(201)
      expect(first.body).toEqual({ isMatched: false, matchId: null })
      expect(second.status).toBe(201)
      const matches = await dataSource.getRepository(Match).find()
      expect(matches).toHaveLength(1)
      expect(matches[0]).toMatchObject({ userAId: older.id, userBId: newer.id, status: 'active', closedAt: null })
      expect(second.body).toEqual({ isMatched: true, matchId: matches[0]!.id })
      expect(createdEvents).toEqual([{ matchId: matches[0]!.id, userIds: [older.id, newer.id] }])
    })

    it('여러 쌍이 동시에 서로 좋아요를 눌러도 쌍마다 매칭이 정확히 하나이고 한쪽만 매칭 응답을 받는다', async () => {
      const pairs: [User, User][] = []
      for (let index = 0; index < CONCURRENT_PAIR_COUNT; index += 1) {
        pairs.push([await createActiveUser(app), await createActiveUser(app)])
      }

      const responses = await Promise.all(pairs.flatMap(([first, second]) => [react(first, second.id, 'like'), react(second, first.id, 'like')]))

      expect(responses.map(response => response.status)).toEqual(Array(CONCURRENT_PAIR_COUNT * 2).fill(201))
      const matches = await dataSource.getRepository(Match).find()
      expect(matches).toHaveLength(CONCURRENT_PAIR_COUNT)
      for (const [index, [first, second]] of pairs.entries()) {
        const match = matches.find(candidate => candidate.userAId === first.id && candidate.userBId === second.id)
        const bodies = [responses[index * 2]!.body, responses[index * 2 + 1]!.body]
        expect(match).toBeDefined()
        expect(bodies).toContainEqual({ isMatched: true, matchId: match!.id })
        expect(bodies).toContainEqual({ isMatched: false, matchId: null })
      }
      await expect(dataSource.getRepository(CardReaction).count()).resolves.toBe(CONCURRENT_PAIR_COUNT * 2)
      expect(createdEvents).toHaveLength(CONCURRENT_PAIR_COUNT)
      expect(new Set(createdEvents.map(event => event.matchId)).size).toBe(CONCURRENT_PAIR_COUNT)
    })

    it('같은 대상에게 두 번 반응하면 409이고 처음 반응만 남는다', async () => {
      const actor = await createActiveUser(app)
      const target = await createActiveUser(app)
      await react(actor, target.id, 'pass')

      const response = await react(actor, target.id, 'like')

      expect(response.status).toBe(409)
      expect(response.body.code).toBe('CONFLICT')
      const reactions = await dataSource.getRepository(CardReaction).find()
      expect(reactions).toHaveLength(1)
      expect(reactions[0]).toMatchObject({ actorId: actor.id, targetId: target.id, type: 'pass' })
    })

    it('같은 대상에게 동시에 두 번 반응하면 하나만 201이고 반응은 한 행이다', async () => {
      const actor = await createActiveUser(app)
      const target = await createActiveUser(app)

      const responses = await Promise.all([react(actor, target.id, 'like'), react(actor, target.id, 'like')])

      expect(responses.map(response => response.status).sort()).toEqual([201, 409])
      await expect(dataSource.getRepository(CardReaction).count()).resolves.toBe(1)
    })

    it('패스한 뒤에 상대가 좋아요를 눌러도 매칭되지 않는다', async () => {
      const passer = await createActiveUser(app)
      const liker = await createActiveUser(app)
      await react(passer, liker.id, 'pass')

      const response = await react(liker, passer.id, 'like')

      expect(response.status).toBe(201)
      expect(response.body).toEqual({ isMatched: false, matchId: null })
      await expect(dataSource.getRepository(Match).count()).resolves.toBe(0)
      expect(createdEvents).toEqual([])
    })

    it('자기 자신에게 반응하면 400이고 행이 남지 않는다', async () => {
      const actor = await createActiveUser(app)

      const response = await react(actor, actor.id, 'like')

      expect(response.status).toBe(400)
      expect(response.body.code).toBe('INVALID_INPUT')
      await expect(dataSource.getRepository(CardReaction).count()).resolves.toBe(0)
    })

    it('없는 사용자에게 반응하면 404이고 행이 남지 않는다', async () => {
      const actor = await createActiveUser(app)

      const response = await react(actor, actor.id + 1000, 'like')

      expect(response.status).toBe(404)
      expect(response.body.code).toBe('NOT_FOUND')
      await expect(dataSource.getRepository(CardReaction).count()).resolves.toBe(0)
    })

    it('온보딩 중인 사용자에게 반응하면 404이고 행이 남지 않는다', async () => {
      const actor = await createActiveUser(app)
      const onboardingUser = await createUser(app)

      const response = await react(actor, onboardingUser.id, 'like')

      expect(response.status).toBe(404)
      expect(response.body.code).toBe('NOT_FOUND')
      await expect(dataSource.getRepository(CardReaction).count()).resolves.toBe(0)
    })

    it.each([
      ['내가 차단한 상대', true],
      ['나를 차단한 상대', false],
    ])('%s에게 반응하면 404이고 행이 남지 않는다', async (_label, isActorBlocker) => {
      const actor = await createActiveUser(app)
      const target = await createActiveUser(app)
      await dataSource
        .getRepository(Block)
        .save(isActorBlocker ? { blockerId: actor.id, blockedId: target.id } : { blockerId: target.id, blockedId: actor.id })

      const response = await react(actor, target.id, 'like')

      expect(response.status).toBe(404)
      expect(response.body.code).toBe('NOT_FOUND')
      await expect(dataSource.getRepository(CardReaction).count()).resolves.toBe(0)
    })

    it('온보딩 중인 사용자가 반응하면 403 ONBOARDING_REQUIRED이고 행이 남지 않는다', async () => {
      const onboardingUser = await createUser(app)
      const target = await createActiveUser(app)

      const response = await react(onboardingUser, target.id, 'like')

      expect(response.status).toBe(403)
      expect(response.body.code).toBe('ONBOARDING_REQUIRED')
      await expect(dataSource.getRepository(CardReaction).count()).resolves.toBe(0)
    })

    it('type이 like·pass가 아니면 400과 type 필드 오류를 준다', async () => {
      const actor = await createActiveUser(app)
      const target = await createActiveUser(app)

      const response = await request(app.getHttpServer())
        .post(`/api/cards/${target.id}/reactions`)
        .set('Cookie', await authCookie(app, actor.id))
        .send({ type: 'superlike' })

      expect(response.status).toBe(400)
      expect(response.body.code).toBe('INVALID_INPUT')
      expect(response.body.issues).toEqual([expect.objectContaining({ path: 'type' })])
      await expect(dataSource.getRepository(CardReaction).count()).resolves.toBe(0)
    })

    it('사용자 id가 숫자가 아니면 400이다', async () => {
      const actor = await createActiveUser(app)

      const response = await react(actor, 'abc', 'like')

      expect(response.status).toBe(400)
      expect(response.body.code).toBe('INVALID_INPUT')
    })

    it('로그인하지 않았으면 401이다', async () => {
      const target = await createActiveUser(app)

      const response = await request(app.getHttpServer()).post(`/api/cards/${target.id}/reactions`).send({ type: 'like' })

      expect(response.status).toBe(401)
    })
  })

  describe('GET /api/matches', () => {
    it('활성 매칭만 최근 활동 순으로 주고 마지막 메시지와 안 읽은 수를 붙인다', async () => {
      const me = await createActiveUser(app)
      const quiet = await createActiveUser(app)
      const chatty = await createActiveUser(app)
      const closed = await createActiveUser(app)
      const stranger = await createActiveUser(app)
      const quietMatch = await saveMatch(me, quiet, { createdAt: new Date('2026-09-21T00:00:00Z') })
      const chattyMatch = await saveMatch(me, chatty, {
        createdAt: new Date('2026-09-17T00:00:00Z'),
        lastMessageAt: new Date('2026-09-26T00:00:00Z'),
      })
      await saveMatch(me, closed, { status: 'closed', closedAt: new Date('2026-09-22T00:00:00Z') })
      const otherMatch = await saveMatch(chatty, stranger)
      await saveMessage(chattyMatch, chatty, { content: '읽은 메시지', readAt: new Date('2026-09-25T00:00:00Z') })
      await saveMessage(chattyMatch, me, { content: '내가 보낸 메시지' })
      await saveMessage(chattyMatch, chatty, { content: '안 읽은 메시지 1' })
      const lastMessage = await saveMessage(chattyMatch, chatty, { content: '안 읽은 메시지 2', createdAt: new Date('2026-09-26T00:00:00Z') })
      await saveMessage(otherMatch, stranger, { content: '남의 매칭 메시지' })

      const response = await getAs(me, '/api/matches')

      expect(response.status).toBe(200)
      expect(response.body).toEqual([
        {
          id: chattyMatch.id,
          partner: { userId: chatty.id, displayName: `사용자${chatty.id}`, avatarUrl: chatty.avatarUrl, githubLogin: chatty.githubLogin },
          lastMessage: {
            id: lastMessage.id,
            matchId: chattyMatch.id,
            senderId: chatty.id,
            content: '안 읽은 메시지 2',
            createdAt: '2026-09-26T00:00:00.000Z',
            readAt: null,
          },
          unreadCount: 2,
          createdAt: '2026-09-17T00:00:00.000Z',
        },
        {
          id: quietMatch.id,
          partner: { userId: quiet.id, displayName: `사용자${quiet.id}`, avatarUrl: quiet.avatarUrl, githubLogin: quiet.githubLogin },
          lastMessage: null,
          unreadCount: 0,
          createdAt: '2026-09-21T00:00:00.000Z',
        },
      ])
    })

    it('매칭이 없으면 빈 목록을 준다', async () => {
      const me = await createActiveUser(app)

      const response = await getAs(me, '/api/matches')

      expect(response.status).toBe(200)
      expect(response.body).toEqual([])
    })

    it('온보딩 중인 사용자이면 403 ONBOARDING_REQUIRED다', async () => {
      const onboardingUser = await createUser(app)

      const response = await getAs(onboardingUser, '/api/matches')

      expect(response.status).toBe(403)
      expect(response.body.code).toBe('ONBOARDING_REQUIRED')
    })
  })

  describe('GET /api/matches/:id', () => {
    it('매칭 상세에는 상대의 GitHub 로그인 이름과 고른 레포의 url이 순서대로 들어 있다', async () => {
      const me = await createActiveUser(app)
      const partner = await createActiveUser(app, { displayName: '지수' })
      await savePinnedRepo(partner, 'second', 1)
      await savePinnedRepo(partner, 'first', 0)
      await savePinnedRepo(me, 'mine', 0)
      const matchId = await likeEachOther(me, partner)

      const response = await getAs(me, `/api/matches/${matchId}`)

      expect(response.status).toBe(200)
      expect(response.body.id).toBe(matchId)
      expect(response.body.partner).toEqual({
        userId: partner.id,
        displayName: '지수',
        avatarUrl: partner.avatarUrl,
        githubLogin: partner.githubLogin,
      })
      expect(response.body.card).toMatchObject({ userId: partner.id, displayName: '지수' })
      expect(response.body.pinnedRepos).toEqual([
        expect.objectContaining({ name: 'first', url: `https://github.com/${partner.githubLogin}/first`, isPinned: true }),
        expect.objectContaining({ name: 'second', url: `https://github.com/${partner.githubLogin}/second`, isPinned: true }),
      ])
      expect(typeof response.body.createdAt).toBe('string')
    })

    it('남의 매칭 id로 조회하면 404다', async () => {
      const first = await createActiveUser(app)
      const second = await createActiveUser(app)
      const outsider = await createActiveUser(app)
      const matchId = await likeEachOther(first, second)

      const response = await getAs(outsider, `/api/matches/${matchId}`)

      expect(response.status).toBe(404)
      expect(response.body.code).toBe('NOT_FOUND')
    })

    it('없는 매칭 id이면 404다', async () => {
      const me = await createActiveUser(app)

      const response = await getAs(me, '/api/matches/999999')

      expect(response.status).toBe(404)
    })
  })

  describe('DELETE /api/matches/:id', () => {
    it('해제하면 204이고 두 사람 모두의 목록과 상세에서 빠지며 match.closed 이벤트가 한 번 난다', async () => {
      const closer = await createActiveUser(app)
      const partner = await createActiveUser(app)
      const matchId = await likeEachOther(closer, partner)

      const response = await deleteAs(closer, `/api/matches/${matchId}`)

      expect(response.status).toBe(204)
      const match = await dataSource.getRepository(Match).findOneByOrFail({ id: matchId })
      expect(match.status).toBe('closed')
      expect(match.closedAt).toBeInstanceOf(Date)
      const lists = await Promise.all([getAs(closer, '/api/matches'), getAs(partner, '/api/matches')])
      expect(lists.map(list => list.body as IMatchSummaryResponse[])).toEqual([[], []])
      const details = await Promise.all([getAs(closer, `/api/matches/${matchId}`), getAs(partner, `/api/matches/${matchId}`)])
      expect(details.map(detail => detail.status)).toEqual([404, 404])
      expect(closedEvents).toEqual([{ matchId, userIds: [closer.id, partner.id] }])
    })

    it('이미 해제된 매칭을 상대가 다시 해제하면 404이고 이벤트는 다시 나지 않는다', async () => {
      const closer = await createActiveUser(app)
      const partner = await createActiveUser(app)
      const matchId = await likeEachOther(closer, partner)
      await deleteAs(closer, `/api/matches/${matchId}`)

      const response = await deleteAs(partner, `/api/matches/${matchId}`)

      expect(response.status).toBe(404)
      expect(closedEvents).toHaveLength(1)
    })

    it('남의 매칭 id로 해제하면 404이고 매칭은 그대로 활성이다', async () => {
      const first = await createActiveUser(app)
      const second = await createActiveUser(app)
      const outsider = await createActiveUser(app)
      const matchId = await likeEachOther(first, second)

      const response = await deleteAs(outsider, `/api/matches/${matchId}`)

      expect(response.status).toBe(404)
      expect(response.body.code).toBe('NOT_FOUND')
      const match = await dataSource.getRepository(Match).findOneByOrFail({ id: matchId })
      expect(match).toMatchObject({ status: 'active', closedAt: null })
      expect(closedEvents).toEqual([])
      const list = await getAs(first, '/api/matches')
      expect((list.body as IMatchSummaryResponse[]).map(summary => summary.id)).toEqual([matchId])
    })
  })

  describe('MatchesService의 다른 닫기 경로', () => {
    it('closeBetween은 인자 순서와 상관없이 두 사람의 활성 매칭만 닫고 이벤트를 한 번 낸다', async () => {
      const first = await createActiveUser(app)
      const second = await createActiveUser(app)
      const third = await createActiveUser(app)
      const target = await saveMatch(first, second)
      const untouched = await saveMatch(first, third)

      await app.get(MatchesService).closeBetween(second.id, first.id)

      const matches = await dataSource.getRepository(Match).find({ order: { id: 'ASC' } })
      expect(matches.map(match => [match.id, match.status])).toEqual([
        [target.id, 'closed'],
        [untouched.id, 'active'],
      ])
      expect(matches[0]!.closedAt).toBeInstanceOf(Date)
      expect(closedEvents).toEqual([{ matchId: target.id, userIds: [first.id, second.id] }])
    })

    it('closeBetween은 활성 매칭이 없거나 이미 닫혔으면 아무것도 바꾸지 않는다', async () => {
      const first = await createActiveUser(app)
      const second = await createActiveUser(app)
      const third = await createActiveUser(app)
      const closedAt = new Date('2026-09-22T00:00:00Z')
      await saveMatch(first, second, { status: 'closed', closedAt })

      await app.get(MatchesService).closeBetween(first.id, second.id)
      await app.get(MatchesService).closeBetween(first.id, third.id)

      const matches = await dataSource.getRepository(Match).find()
      expect(matches).toHaveLength(1)
      expect(matches[0]).toMatchObject({ status: 'closed', closedAt })
      expect(closedEvents).toEqual([])
    })

    it('closeAllForUser는 그 사용자의 활성 매칭을 모두 닫고 매칭마다 이벤트를 하나씩 내며 남의 매칭은 그대로 둔다', async () => {
      const leaving = await createActiveUser(app)
      const older = await createActiveUser(app)
      const newer = await createActiveUser(app)
      const alreadyClosed = await createActiveUser(app)
      const asUserA = await saveMatch(leaving, older)
      const asUserB = await saveMatch(newer, leaving)
      await saveMatch(leaving, alreadyClosed, { status: 'closed', closedAt: new Date('2026-09-22T00:00:00Z') })
      const othersMatch = await saveMatch(older, newer)

      await app.get(MatchesService).closeAllForUser(leaving.id)

      const activeMatches = await dataSource.getRepository(Match).find({ where: { status: 'active' } })
      expect(activeMatches.map(match => match.id)).toEqual([othersMatch.id])
      expect(closedEvents).toHaveLength(2)
      expect(closedEvents).toContainEqual({ matchId: asUserA.id, userIds: [leaving.id, older.id] })
      expect(closedEvents).toContainEqual({ matchId: asUserB.id, userIds: [leaving.id, newer.id] })
    })

    it('동시에 양쪽이 해제해도 match.closed 이벤트는 한 번만 난다', async () => {
      const first = await createActiveUser(app)
      const second = await createActiveUser(app)
      const match = await saveMatch(first, second)

      const responses = await Promise.all([deleteAs(first, `/api/matches/${match.id}`), deleteAs(second, `/api/matches/${match.id}`)])

      expect(responses.map(response => response.status)).toContain(204)
      expect(closedEvents).toEqual([{ matchId: match.id, userIds: [first.id, second.id] }])
    })
  })
})
