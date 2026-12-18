import { toSyncResponse } from './github.util'

describe('toSyncResponse', () => {
  it('동기화 시각을 ISO 문자열로 바꾼다', () => {
    const lastSyncedAt = new Date('2026-10-04T03:00:00.000Z')

    expect(toSyncResponse(lastSyncedAt)).toEqual({ lastSyncedAt: '2026-10-04T03:00:00.000Z' })
  })
})
