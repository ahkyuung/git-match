import { REPORT_METADATA } from '../../test/constants/reports.constant'
import { REPORT_DETAIL_MAX, REPORT_REASONS } from '../common/domain.constant'
import { createValidationPipe } from '../common/validation.pipe'

describe('ReportDto', () => {
  const pipe = createValidationPipe()

  it.each(REPORT_REASONS)('사유가 %s이면 통과한다', async reason => {
    await expect(pipe.transform({ userId: 3, reason }, REPORT_METADATA)).resolves.toEqual({ userId: 3, reason })
  })

  it.each([
    ['빈 문자열', ''],
    ['최대 길이', '가'.repeat(REPORT_DETAIL_MAX)],
    ['최대 길이만큼의 이모지', '🙂'.repeat(REPORT_DETAIL_MAX)],
  ])('상세가 %s이면 통과한다', async (_label, detail) => {
    await expect(pipe.transform({ userId: 3, reason: 'spam', detail }, REPORT_METADATA)).resolves.toEqual({ userId: 3, reason: 'spam', detail })
  })

  it.each([
    ['userId', '빠졌으면', { reason: 'spam' }],
    ['userId', '문자열이면', { userId: '3', reason: 'spam' }],
    ['userId', '0이면', { userId: 0, reason: 'spam' }],
    ['userId', '소수이면', { userId: 1.5, reason: 'spam' }],
    ['reason', '빠졌으면', { userId: 3 }],
    ['reason', '모르는 값이면', { userId: 3, reason: 'boring' }],
    ['reason', '대문자이면', { userId: 3, reason: 'SPAM' }],
    ['detail', '최대 길이보다 한 글자 길면', { userId: 3, reason: 'spam', detail: '가'.repeat(REPORT_DETAIL_MAX + 1) }],
    ['detail', '문자열이 아니면', { userId: 3, reason: 'spam', detail: 12 }],
  ])('%s가 %s INVALID_INPUT과 그 필드의 오류를 준다', async (path, _label, body) => {
    await expect(pipe.transform(body, REPORT_METADATA)).rejects.toMatchObject({
      code: 'INVALID_INPUT',
      issues: expect.arrayContaining([expect.objectContaining({ path })]),
    })
  })

  it('정해지지 않은 필드가 있으면 INVALID_INPUT을 준다', async () => {
    await expect(pipe.transform({ userId: 3, reason: 'spam', matchId: 1 }, REPORT_METADATA)).rejects.toMatchObject({ code: 'INVALID_INPUT' })
  })
})
