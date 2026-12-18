import type { IMessageResponse } from '../../src/common/contract.interface'
import type { Match } from '../../src/database/entities/match.entity'
import type { Message } from '../../src/database/entities/message.entity'

export const USER_ID = 3
export const PARTNER_ID = 7
export const OUTSIDER_ID = 9
export const MATCH_ID = 5
export const MATCH = { id: MATCH_ID, userAId: USER_ID, userBId: PARTNER_ID, status: 'active' } as Match

// read_at이 초 단위 컬럼이라 밀리초가 있는 시각으로 잘라 내는지 확인함
export const NOW = new Date('2026-10-04T09:00:00.789Z')
export const NOW_IN_SECONDS = new Date('2026-10-04T09:00:00.000Z')

export const MESSAGE_ID = 11
export const MESSAGE = { id: MESSAGE_ID, matchId: MATCH_ID, senderId: USER_ID, content: '안녕하세요', readAt: null, createdAt: NOW } as Message
export const MESSAGE_RESPONSE: IMessageResponse = {
  id: MESSAGE_ID,
  matchId: MATCH_ID,
  senderId: USER_ID,
  content: '안녕하세요',
  createdAt: NOW.toISOString(),
  readAt: null,
}

export const ACCESS_TOKEN = 'access.token.value'
export const OTHER_ORIGIN = 'https://evil.example.test'
export const SOCKET_EVENT_WAIT_MS = 5_000
export const SHORT_TOKEN_TTL_SECONDS = 1
export const TOKEN_EXPIRY_POLL_MS = 100
export const CONCURRENT_MESSAGE_COUNT = 10
export const PAGE_MESSAGE_COUNT = 35
// REST 본문 한도(100KB)보다 작고 메시지 최대 길이보다는 훨씬 긴 길이
export const LONG_CONTENT_LENGTH = 20_000
// 소켓 서버가 한 메시지로 받는 최대 크기(1MB)를 넘는 길이
export const OVERSIZED_CONTENT_LENGTH = 2_000_000
export const OLDER_MATCH_CREATED_AT = new Date('2020-01-01T00:00:00.000Z')
export const NEWER_MATCH_CREATED_AT = new Date('2020-01-05T00:00:00.000Z')
export const MISSING_ID_OFFSET = 100_000
