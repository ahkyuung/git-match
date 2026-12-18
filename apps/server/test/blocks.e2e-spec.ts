import type { INestApplication } from '@nestjs/common'
import { EventEmitter2 } from '@nestjs/event-emitter'
import request, { type Response } from 'supertest'
import type { App } from 'supertest/types'
import { DataSource } from 'typeorm'

import { BlocksService } from '../src/blocks/blocks.service'
import type { ICardResponse, IMatchSummaryResponse } from '../src/common/contract.interface'
import { REPORT_DETAIL_MAX, type TReactionType } from '../src/common/domain.constant'
import type { IErrorIssue } from '../src/common/error.constant'
import { type IMatchEvent, MATCH_CLOSED_EVENT } from '../src/common/event.constant'
import { Block } from '../src/database/entities/block.entity'
import { CardReaction } from '../src/database/entities/cardReaction.entity'
import { Match } from '../src/database/entities/match.entity'
import { Report } from '../src/database/entities/report.entity'
import type { User } from '../src/database/entities/user.entity'
import { RACE_PAIR_COUNT } from './constants/blocks.constant'
import { createTestApp } from './createTestApp'
import { authCookie, createActiveUser, createUser } from './factories'
import { resetDatabase } from './resetDatabase'

describe('차단·신고 (e2e)', () => {
  let app: INestApplication<App>
  let dataSource: DataSource
  let emit: jest.SpyInstance

  const readClosedEvents = (): IMatchEvent[] => emit.mock.calls.filter(([eventName]) => eventName === MATCH_CLOSED_EVENT).map(([, event]) => event)

  const getAs = async (user: User, path: string): Promise<Response> =>
    request(app.getHttpServer())
      .get(path)
      .set('Cookie', await authCookie(app, user.id))

  const postAs = async (user: User, path: string, body: object): Promise<Response> =>
    request(app.getHttpServer())
      .post(path)
      .set('Cookie', await authCookie(app, user.id))
      .send(body)

  const deleteAs = async (user: User, path: string): Promise<Response> =>
    request(app.getHttpServer())
      .delete(path)
      .set('Cookie', await authCookie(app, user.id))

  const block = (blocker: User, blockedId: number): Promise<Response> => postAs(blocker, '/api/blocks', { userId: blockedId })

  const react = (actor: User, targetId: number, type: TReactionType): Promise<Response> => postAs(actor, `/api/cards/${targetId}/reactions`, { type })

  const readIssuePaths = (response: Response): string[] => {
    const issues: IErrorIssue[] = response.body.issues
    return [...new Set(issues.map(issue => issue.path))]
  }

  const readFeedUserIds = async (viewer: User): Promise<number[]> => {
    const response = await getAs(viewer, '/api/cards?limit=20')
    const cards: ICardResponse[] = response.body
    return cards.map(card => card.userId)
  }

  const readMatchIds = async (user: User): Promise<number[]> => {
    const response = await getAs(user, '/api/matches')
    const matches: IMatchSummaryResponse[] = response.body
    return matches.map(match => match.id)
  }

  const likeEachOther = async (first: User, second: User): Promise<number> => {
    await react(first, second.id, 'like')
    const response = await react(second, first.id, 'like')
    return response.body.matchId
  }

  const saveBlock = (blocker: User, blocked: User, createdAt?: Date): Promise<Block> =>
    dataSource.getRepository(Block).save({ blockerId: blocker.id, blockedId: blocked.id, ...(createdAt ? { createdAt } : {}) })

  const countBlocks = (): Promise<number> => dataSource.getRepository(Block).count()

  const countReports = (): Promise<number> => dataSource.getRepository(Report).count()

  const countActiveMatches = (): Promise<number> => dataSource.getRepository(Match).countBy({ status: 'active' })

  beforeAll(async () => {
    app = await createTestApp()
    // 동시 요청이 같은 서버로 들어가게 미리 포트를 엶
    await app.listen(0)
    dataSource = app.get(DataSource)
    emit = jest.spyOn(app.get(EventEmitter2), 'emit')
  })

  beforeEach(async () => {
    await resetDatabase(app)
    emit.mockClear()
  })

  afterAll(async () => {
    emit.mockRestore()
    await app.close()
  })

  describe('POST /api/blocks', () => {
    it('차단하면 201에 본문이 없고 내가 건 차단 한 행이 남는다', async () => {
      const blocker = await createActiveUser(app)
      const blocked = await createActiveUser(app)

      const response = await block(blocker, blocked.id)

      expect(response.status).toBe(201)
      expect(response.body).toEqual({})
      const blocks = await dataSource.getRepository(Block).find()
      expect(blocks).toHaveLength(1)
      expect(blocks[0]).toMatchObject({ blockerId: blocker.id, blockedId: blocked.id })
    })

    it('둘 사이의 활성 매칭을 닫고 match.closed 이벤트를 한 번 내며 다른 매칭은 그대로 둔다', async () => {
      const blocker = await createActiveUser(app)
      const blocked = await createActiveUser(app)
      const friend = await createActiveUser(app)
      const matchId = await likeEachOther(blocker, blocked)
      const friendMatchId = await likeEachOther(blocker, friend)

      const response = await block(blocker, blocked.id)

      expect(response.status).toBe(201)
      const match = await dataSource.getRepository(Match).findOneByOrFail({ id: matchId })
      expect(match.status).toBe('closed')
      expect(match.closedAt).toBeInstanceOf(Date)
      expect(readClosedEvents()).toEqual([{ matchId, userIds: [blocker.id, blocked.id] }])
      await expect(readMatchIds(blocker)).resolves.toEqual([friendMatchId])
      await expect(readMatchIds(blocked)).resolves.toEqual([])
    })

    it('차단당한 쪽이 차단해도 같은 매칭이 닫힌다', async () => {
      const older = await createActiveUser(app)
      const newer = await createActiveUser(app)
      const matchId = await likeEachOther(older, newer)

      const response = await block(newer, older.id)

      expect(response.status).toBe(201)
      await expect(countActiveMatches()).resolves.toBe(0)
      expect(readClosedEvents()).toEqual([{ matchId, userIds: [older.id, newer.id] }])
    })

    it('차단하면 어느 쪽이 걸었든 서로의 카드 피드에서 빠지고 서로 반응할 수 없다', async () => {
      const blocker = await createActiveUser(app)
      const blocked = await createActiveUser(app)
      const bystander = await createActiveUser(app)
      const feedsBefore = await Promise.all([readFeedUserIds(blocker), readFeedUserIds(blocked)])

      await block(blocker, blocked.id)

      expect(feedsBefore[0]).toContain(blocked.id)
      expect(feedsBefore[1]).toContain(blocker.id)
      await expect(readFeedUserIds(blocker)).resolves.toEqual([bystander.id])
      await expect(readFeedUserIds(blocked)).resolves.toEqual([bystander.id])
      const reactions = await Promise.all([react(blocker, blocked.id, 'like'), react(blocked, blocker.id, 'like')])
      expect(reactions.map(reaction => [reaction.status, reaction.body.code])).toEqual([
        [404, 'NOT_FOUND'],
        [404, 'NOT_FOUND'],
      ])
      await expect(dataSource.getRepository(CardReaction).count()).resolves.toBe(0)
    })

    it('이미 차단한 상대를 다시 차단해도 201이고 행은 하나이며 처음 차단 시각이 그대로다', async () => {
      const blocker = await createActiveUser(app)
      const blocked = await createActiveUser(app)
      const firstBlock = await saveBlock(blocker, blocked, new Date('2026-09-17T00:00:00Z'))

      const response = await block(blocker, blocked.id)

      expect(response.status).toBe(201)
      const blocks = await dataSource.getRepository(Block).find()
      expect(blocks).toEqual([expect.objectContaining({ id: firstBlock.id, createdAt: new Date('2026-09-17T00:00:00Z') })])
      expect(readClosedEvents()).toEqual([])
    })

    it('여러 쌍이 같은 상대를 동시에 두 번씩 차단해도 모두 201이고 쌍마다 행은 하나이며 매칭은 한 번씩만 닫힌다', async () => {
      const pairs: [User, User][] = []
      const matchIds: number[] = []
      for (let index = 0; index < RACE_PAIR_COUNT; index += 1) {
        const pair: [User, User] = [await createActiveUser(app), await createActiveUser(app)]
        matchIds.push(await likeEachOther(pair[0], pair[1]))
        pairs.push(pair)
      }

      const responses = await Promise.all(pairs.flatMap(([blocker, blocked]) => [block(blocker, blocked.id), block(blocker, blocked.id)]))

      expect(responses.map(response => response.status)).toEqual(Array(RACE_PAIR_COUNT * 2).fill(201))
      await expect(countBlocks()).resolves.toBe(RACE_PAIR_COUNT)
      await expect(countActiveMatches()).resolves.toBe(0)
      expect(
        readClosedEvents()
          .map(event => event.matchId)
          .toSorted((left, right) => left - right)
      ).toEqual(matchIds)
    })

    it('서로 동시에 차단하면 둘 다 201이고 방향마다 한 행씩 남는다', async () => {
      const first = await createActiveUser(app)
      const second = await createActiveUser(app)

      const responses = await Promise.all([block(first, second.id), block(second, first.id)])

      expect(responses.map(response => response.status)).toEqual([201, 201])
      const blocks = await dataSource.getRepository(Block).find({ order: { blockerId: 'ASC' } })
      expect(blocks.map(saved => [saved.blockerId, saved.blockedId])).toEqual([
        [first.id, second.id],
        [second.id, first.id],
      ])
    })

    it('자기 자신을 차단하면 400 INVALID_INPUT이고 행이 남지 않는다', async () => {
      const blocker = await createActiveUser(app)

      const response = await block(blocker, blocker.id)

      expect(response.status).toBe(400)
      expect(response.body.code).toBe('INVALID_INPUT')
      await expect(countBlocks()).resolves.toBe(0)
    })

    it('없는 사용자를 차단하면 404 NOT_FOUND이고 행이 남지 않는다', async () => {
      const blocker = await createActiveUser(app)

      const response = await block(blocker, blocker.id + 1000)

      expect(response.status).toBe(404)
      expect(response.body.code).toBe('NOT_FOUND')
      await expect(countBlocks()).resolves.toBe(0)
    })

    it('온보딩 중인 사용자를 차단하면 404 NOT_FOUND이고 행이 남지 않는다', async () => {
      const blocker = await createActiveUser(app)
      const onboardingUser = await createUser(app)

      const response = await block(blocker, onboardingUser.id)

      expect(response.status).toBe(404)
      expect(response.body.code).toBe('NOT_FOUND')
      await expect(countBlocks()).resolves.toBe(0)
    })

    it.each([
      ['빠졌으면', {}],
      ['문자열이면', { userId: '3' }],
      ['0이면', { userId: 0 }],
      ['소수이면', { userId: 1.5 }],
    ])('userId가 %s 400 INVALID_INPUT과 userId 필드 오류를 준다', async (_label, body) => {
      const blocker = await createActiveUser(app)

      const response = await postAs(blocker, '/api/blocks', body)

      expect(response.status).toBe(400)
      expect(response.body.code).toBe('INVALID_INPUT')
      expect(readIssuePaths(response)).toEqual(['userId'])
      await expect(countBlocks()).resolves.toBe(0)
    })

    it('정해지지 않은 필드를 보내면 400 INVALID_INPUT과 그 필드의 오류를 준다', async () => {
      const blocker = await createActiveUser(app)
      const blocked = await createActiveUser(app)

      const response = await postAs(blocker, '/api/blocks', { userId: blocked.id, blockerId: blocked.id })

      expect(response.status).toBe(400)
      expect(response.body.code).toBe('INVALID_INPUT')
      expect(readIssuePaths(response)).toEqual(['blockerId'])
      await expect(countBlocks()).resolves.toBe(0)
    })
  })

  describe('좋아요와 차단이 겹칠 때', () => {
    it('한쪽이 이미 좋아요 한 상대의 좋아요와 차단이 동시에 와도 활성 매칭이 남지 않고 500이 없다', async () => {
      const pairs: [User, User][] = []
      for (let index = 0; index < RACE_PAIR_COUNT; index += 1) {
        const pair: [User, User] = [await createActiveUser(app), await createActiveUser(app)]
        await react(pair[0], pair[1].id, 'like')
        pairs.push(pair)
      }

      const responses = await Promise.all(
        pairs.flatMap(([first, second], index) => [
          react(second, first.id, 'like'),
          index % 2 === 0 ? block(first, second.id) : block(second, first.id),
        ])
      )

      for (const [index] of pairs.entries()) {
        expect([201, 404]).toContain(responses[index * 2]!.status)
        expect(responses[index * 2 + 1]!.status).toBe(201)
      }
      await expect(countActiveMatches()).resolves.toBe(0)
      await expect(countBlocks()).resolves.toBe(RACE_PAIR_COUNT)
      const matches = await dataSource.getRepository(Match).find()
      expect(matches).toHaveLength(responses.filter(response => response.body.isMatched === true).length)
      expect(
        readClosedEvents()
          .map(event => event.matchId)
          .toSorted((left, right) => left - right)
      ).toEqual(matches.map(match => match.id).toSorted((left, right) => left - right))
    })

    it('서로 좋아요와 차단 세 요청이 동시에 와도 활성 매칭이 남지 않고 500이 없다', async () => {
      const pairs: [User, User][] = []
      for (let index = 0; index < RACE_PAIR_COUNT; index += 1) {
        pairs.push([await createActiveUser(app), await createActiveUser(app)])
      }

      const responses = await Promise.all(
        pairs.flatMap(([first, second], index) => [
          react(first, second.id, 'like'),
          react(second, first.id, 'like'),
          index % 2 === 0 ? block(first, second.id) : block(second, first.id),
        ])
      )

      for (const [index] of pairs.entries()) {
        expect([201, 404]).toContain(responses[index * 3]!.status)
        expect([201, 404]).toContain(responses[index * 3 + 1]!.status)
        expect(responses[index * 3 + 2]!.status).toBe(201)
      }
      await expect(countActiveMatches()).resolves.toBe(0)
      await expect(countBlocks()).resolves.toBe(RACE_PAIR_COUNT)
      const matches = await dataSource.getRepository(Match).find()
      expect(readClosedEvents()).toHaveLength(matches.length)
      for (const [first, second] of pairs) {
        await expect(readMatchIds(first)).resolves.toEqual([])
        await expect(readMatchIds(second)).resolves.toEqual([])
      }
    })
  })

  describe('GET /api/blocks', () => {
    it('내가 건 차단만 최근 순으로 주고 상대의 id·표시 이름·차단 시각만 담는다', async () => {
      const me = await createActiveUser(app)
      const earlier = await createActiveUser(app, { displayName: '먼저차단' })
      const later = await createActiveUser(app, { displayName: '나중차단' })
      const blockedMe = await createActiveUser(app)
      await saveBlock(me, later, new Date('2026-09-26T00:00:00Z'))
      await saveBlock(me, earlier, new Date('2026-09-17T00:00:00Z'))
      await saveBlock(blockedMe, me)
      await saveBlock(blockedMe, earlier)

      const response = await getAs(me, '/api/blocks')

      expect(response.status).toBe(200)
      expect(response.body).toEqual([
        { userId: later.id, displayName: '나중차단', createdAt: '2026-09-26T00:00:00.000Z' },
        { userId: earlier.id, displayName: '먼저차단', createdAt: '2026-09-17T00:00:00.000Z' },
      ])
      expect(JSON.stringify(response.body)).not.toContain(later.githubLogin)
    })

    it('방금 차단한 상대가 목록 맨 앞에 온다', async () => {
      const me = await createActiveUser(app)
      const first = await createActiveUser(app)
      const second = await createActiveUser(app)
      await block(me, first.id)
      await block(me, second.id)

      const response = await getAs(me, '/api/blocks')

      const blocks: { userId: number }[] = response.body
      expect(blocks.map(saved => saved.userId)).toEqual([second.id, first.id])
    })

    it('차단한 사람이 없으면 빈 목록을 준다', async () => {
      const me = await createActiveUser(app)

      const response = await getAs(me, '/api/blocks')

      expect(response.status).toBe(200)
      expect(response.body).toEqual([])
    })
  })

  describe('DELETE /api/blocks/:userId', () => {
    it('차단을 풀면 204이고 목록에서 빠지며 서로의 카드 피드에 다시 나온다', async () => {
      const blocker = await createActiveUser(app)
      const blocked = await createActiveUser(app)
      await block(blocker, blocked.id)

      const response = await deleteAs(blocker, `/api/blocks/${blocked.id}`)

      expect(response.status).toBe(204)
      await expect(countBlocks()).resolves.toBe(0)
      const list = await getAs(blocker, '/api/blocks')
      expect(list.body).toEqual([])
      await expect(readFeedUserIds(blocker)).resolves.toEqual([blocked.id])
      await expect(readFeedUserIds(blocked)).resolves.toEqual([blocker.id])
    })

    it('상대가 나에게 건 차단은 내가 풀 수 없다', async () => {
      const blocker = await createActiveUser(app)
      const blocked = await createActiveUser(app)
      await block(blocker, blocked.id)

      const response = await deleteAs(blocked, `/api/blocks/${blocker.id}`)

      expect(response.status).toBe(204)
      await expect(countBlocks()).resolves.toBe(1)
      await expect(readFeedUserIds(blocked)).resolves.toEqual([])
    })

    it('차단을 풀어도 닫힌 매칭은 다시 열리지 않는다', async () => {
      const blocker = await createActiveUser(app)
      const blocked = await createActiveUser(app)
      await likeEachOther(blocker, blocked)
      await block(blocker, blocked.id)

      await deleteAs(blocker, `/api/blocks/${blocked.id}`)

      await expect(countActiveMatches()).resolves.toBe(0)
      await expect(readMatchIds(blocker)).resolves.toEqual([])
    })

    it.each([
      ['차단한 적 없는 사용자', 0],
      ['없는 사용자', 1000],
    ])('%s의 차단을 풀어도 204이고 남의 차단은 그대로다', async (_label, idOffset) => {
      const me = await createActiveUser(app)
      const other = await createActiveUser(app)
      const stranger = await createActiveUser(app)
      await saveBlock(other, stranger)

      const response = await deleteAs(me, `/api/blocks/${stranger.id + idOffset}`)

      expect(response.status).toBe(204)
      await expect(countBlocks()).resolves.toBe(1)
    })

    it('사용자 id가 숫자가 아니면 400 INVALID_INPUT이다', async () => {
      const me = await createActiveUser(app)

      const response = await deleteAs(me, '/api/blocks/abc')

      expect(response.status).toBe(400)
      expect(response.body.code).toBe('INVALID_INPUT')
    })
  })

  describe('POST /api/reports', () => {
    it('신고하면 201에 본문이 없고 사유·상세가 저장되며 상대가 자동으로 차단된다', async () => {
      const reporter = await createActiveUser(app)
      const target = await createActiveUser(app, { displayName: '신고대상' })

      const response = await postAs(reporter, '/api/reports', { userId: target.id, reason: 'harassment', detail: '욕설을 보냈어요' })

      expect(response.status).toBe(201)
      expect(response.body).toEqual({})
      const reports = await dataSource.getRepository(Report).find()
      expect(reports).toHaveLength(1)
      expect(reports[0]).toMatchObject({ reporterId: reporter.id, targetId: target.id, reason: 'harassment', detail: '욕설을 보냈어요' })
      const list = await getAs(reporter, '/api/blocks')
      expect(list.body).toEqual([{ userId: target.id, displayName: '신고대상', createdAt: expect.any(String) }])
    })

    it('신고하면 둘 사이의 활성 매칭이 닫히고 match.closed 이벤트가 한 번 나며 서로의 피드와 반응에서 빠진다', async () => {
      const reporter = await createActiveUser(app)
      const target = await createActiveUser(app)
      const bystander = await createActiveUser(app)
      const matchId = await likeEachOther(reporter, target)

      const response = await postAs(reporter, '/api/reports', { userId: target.id, reason: 'fake' })

      expect(response.status).toBe(201)
      await expect(countActiveMatches()).resolves.toBe(0)
      expect(readClosedEvents()).toEqual([{ matchId, userIds: [reporter.id, target.id] }])
      await expect(readMatchIds(target)).resolves.toEqual([])
      await expect(readFeedUserIds(reporter)).resolves.toEqual([bystander.id])
      await expect(readFeedUserIds(target)).resolves.toEqual([bystander.id])
      const reaction = await react(bystander, reporter.id, 'like')
      expect(reaction.status).toBe(201)
    })

    it('상세를 보내지 않으면 빈 문자열로 저장한다', async () => {
      const reporter = await createActiveUser(app)
      const target = await createActiveUser(app)

      const response = await postAs(reporter, '/api/reports', { userId: target.id, reason: 'spam' })

      expect(response.status).toBe(201)
      const report = await dataSource.getRepository(Report).findOneByOrFail({ reporterId: reporter.id })
      expect(report.detail).toBe('')
    })

    it('상세가 이모지로 최대 길이여도 그대로 저장한다', async () => {
      const reporter = await createActiveUser(app)
      const target = await createActiveUser(app)
      const detail = '🙂'.repeat(REPORT_DETAIL_MAX)

      const response = await postAs(reporter, '/api/reports', { userId: target.id, reason: 'other', detail })

      expect(response.status).toBe(201)
      const report = await dataSource.getRepository(Report).findOneByOrFail({ reporterId: reporter.id })
      expect(report.detail).toBe(detail)
    })

    it('이미 차단한 상대를 신고해도 201이고 차단은 한 행 그대로다', async () => {
      const reporter = await createActiveUser(app)
      const target = await createActiveUser(app)
      await block(reporter, target.id)

      const response = await postAs(reporter, '/api/reports', { userId: target.id, reason: 'spam' })

      expect(response.status).toBe(201)
      await expect(countReports()).resolves.toBe(1)
      await expect(countBlocks()).resolves.toBe(1)
    })

    it('같은 상대를 두 번 신고하면 409 CONFLICT이고 처음 신고만 남는다', async () => {
      const reporter = await createActiveUser(app)
      const target = await createActiveUser(app)
      await postAs(reporter, '/api/reports', { userId: target.id, reason: 'spam', detail: '처음' })

      const response = await postAs(reporter, '/api/reports', { userId: target.id, reason: 'fake', detail: '다시' })

      expect(response.status).toBe(409)
      expect(response.body.code).toBe('CONFLICT')
      const reports = await dataSource.getRepository(Report).find()
      expect(reports).toHaveLength(1)
      expect(reports[0]).toMatchObject({ reason: 'spam', detail: '처음' })
    })

    it('신고한 뒤 차단을 풀고 다시 신고하면 409이고 차단이 다시 걸리지 않는다', async () => {
      const reporter = await createActiveUser(app)
      const target = await createActiveUser(app)
      await postAs(reporter, '/api/reports', { userId: target.id, reason: 'spam' })
      await deleteAs(reporter, `/api/blocks/${target.id}`)

      const response = await postAs(reporter, '/api/reports', { userId: target.id, reason: 'spam' })

      expect(response.status).toBe(409)
      await expect(countBlocks()).resolves.toBe(0)
    })

    it('같은 상대를 동시에 두 번 신고하면 하나만 201이고 신고와 차단은 한 행씩이다', async () => {
      const reporter = await createActiveUser(app)
      const target = await createActiveUser(app)
      const body = { userId: target.id, reason: 'spam' }

      const responses = await Promise.all([
        postAs(reporter, '/api/reports', body),
        postAs(reporter, '/api/reports', body),
        postAs(reporter, '/api/reports', body),
      ])

      expect(responses.map(response => response.status).toSorted((left, right) => left - right)).toEqual([201, 409, 409])
      await expect(countReports()).resolves.toBe(1)
      await expect(countBlocks()).resolves.toBe(1)
    })

    it('서로 동시에 신고하면 둘 다 201이고 신고와 차단이 방향마다 한 행씩 남는다', async () => {
      const first = await createActiveUser(app)
      const second = await createActiveUser(app)
      const matchId = await likeEachOther(first, second)

      const responses = await Promise.all([
        postAs(first, '/api/reports', { userId: second.id, reason: 'spam' }),
        postAs(second, '/api/reports', { userId: first.id, reason: 'spam' }),
      ])

      expect(responses.map(response => response.status)).toEqual([201, 201])
      await expect(countReports()).resolves.toBe(2)
      await expect(countBlocks()).resolves.toBe(2)
      expect(readClosedEvents()).toEqual([{ matchId, userIds: [first.id, second.id] }])
    })

    it('자동 차단이 실패하면 500이지만 신고는 남고, 다시 신고하면 409이며 직접 차단할 수 있다', async () => {
      const reporter = await createActiveUser(app)
      const target = await createActiveUser(app)
      const failingBlock = jest.spyOn(app.get(BlocksService), 'block').mockRejectedValueOnce(new Error('차단 저장 실패'))

      const response = await postAs(reporter, '/api/reports', { userId: target.id, reason: 'spam', detail: '남아야 하는 신고' })
      failingBlock.mockRestore()

      expect(response.status).toBe(500)
      expect(response.body.code).toBe('INTERNAL')
      const reports = await dataSource.getRepository(Report).find()
      expect(reports).toEqual([expect.objectContaining({ reporterId: reporter.id, targetId: target.id, detail: '남아야 하는 신고' })])
      await expect(countBlocks()).resolves.toBe(0)
      const retry = await postAs(reporter, '/api/reports', { userId: target.id, reason: 'spam' })
      expect(retry.status).toBe(409)
      const manualBlock = await block(reporter, target.id)
      expect(manualBlock.status).toBe(201)
      await expect(countBlocks()).resolves.toBe(1)
    })

    it('자기 자신을 신고하면 400 INVALID_INPUT이고 신고도 차단도 남지 않는다', async () => {
      const reporter = await createActiveUser(app)

      const response = await postAs(reporter, '/api/reports', { userId: reporter.id, reason: 'spam' })

      expect(response.status).toBe(400)
      expect(response.body.code).toBe('INVALID_INPUT')
      await expect(countReports()).resolves.toBe(0)
      await expect(countBlocks()).resolves.toBe(0)
    })

    it('없는 사용자를 신고하면 404 NOT_FOUND이고 신고도 차단도 남지 않는다', async () => {
      const reporter = await createActiveUser(app)

      const response = await postAs(reporter, '/api/reports', { userId: reporter.id + 1000, reason: 'spam' })

      expect(response.status).toBe(404)
      expect(response.body.code).toBe('NOT_FOUND')
      await expect(countReports()).resolves.toBe(0)
      await expect(countBlocks()).resolves.toBe(0)
    })

    it('온보딩 중인 사용자를 신고하면 404 NOT_FOUND이고 신고도 차단도 남지 않는다', async () => {
      const reporter = await createActiveUser(app)
      const onboardingUser = await createUser(app)

      const response = await postAs(reporter, '/api/reports', { userId: onboardingUser.id, reason: 'spam' })

      expect(response.status).toBe(404)
      expect(response.body.code).toBe('NOT_FOUND')
      await expect(countReports()).resolves.toBe(0)
      await expect(countBlocks()).resolves.toBe(0)
    })

    it.each([
      ['userId', '빠졌으면', { reason: 'spam' }],
      ['userId', '문자열이면', { userId: '3', reason: 'spam' }],
      ['reason', '빠졌으면', { userId: 3 }],
      ['reason', '목록에 없는 값이면', { userId: 3, reason: 'boring' }],
      ['detail', '최대 길이보다 한 글자 길면', { userId: 3, reason: 'spam', detail: '가'.repeat(REPORT_DETAIL_MAX + 1) }],
      ['detail', '문자열이 아니면', { userId: 3, reason: 'spam', detail: 12 }],
      ['matchId', '라는 정해지지 않은 필드가 있으면', { userId: 3, reason: 'spam', matchId: 1 }],
    ])('%s가 %s 400 INVALID_INPUT과 그 필드의 오류를 주고 아무것도 남기지 않는다', async (path, _label, body) => {
      const reporter = await createActiveUser(app)
      await createActiveUser(app)
      await createActiveUser(app)

      const response = await postAs(reporter, '/api/reports', body)

      expect(response.status).toBe(400)
      expect(response.body.code).toBe('INVALID_INPUT')
      expect(readIssuePaths(response)).toEqual([path])
      await expect(countReports()).resolves.toBe(0)
      await expect(countBlocks()).resolves.toBe(0)
    })
  })

  describe('접근 제한', () => {
    const routes: [string, (targetId: number) => request.Test][] = [
      ['GET /api/blocks', () => request(app.getHttpServer()).get('/api/blocks')],
      ['POST /api/blocks', targetId => request(app.getHttpServer()).post('/api/blocks').send({ userId: targetId })],
      ['DELETE /api/blocks/:userId', targetId => request(app.getHttpServer()).delete(`/api/blocks/${targetId}`)],
      ['POST /api/reports', targetId => request(app.getHttpServer()).post('/api/reports').send({ userId: targetId, reason: 'spam' })],
    ]

    it.each(routes)('온보딩 중인 사용자가 %s를 부르면 403 ONBOARDING_REQUIRED이고 아무것도 바뀌지 않는다', async (_route, send) => {
      const target = await createActiveUser(app)
      const onboardingUser = await createUser(app)
      await saveBlock(onboardingUser, target)

      const response = await send(target.id).set('Cookie', await authCookie(app, onboardingUser.id))

      expect(response.status).toBe(403)
      expect(response.body.code).toBe('ONBOARDING_REQUIRED')
      await expect(countBlocks()).resolves.toBe(1)
      await expect(countReports()).resolves.toBe(0)
    })

    it.each(routes)('로그인하지 않고 %s를 부르면 401 UNAUTHORIZED이고 아무것도 바뀌지 않는다', async (_route, send) => {
      const blocker = await createActiveUser(app)
      const target = await createActiveUser(app)
      await saveBlock(blocker, target)

      const response = await send(target.id)

      expect(response.status).toBe(401)
      expect(response.body.code).toBe('UNAUTHORIZED')
      await expect(countBlocks()).resolves.toBe(1)
      await expect(countReports()).resolves.toBe(0)
    })
  })
})
