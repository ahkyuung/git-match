import { z } from 'zod'

import { REPORT_DETAIL_MAX, REPORT_REASONS } from '@/lib/domain.constant'

export const reportSchema = z.object({
  reason: z.enum(REPORT_REASONS, { error: '사유를 선택해 주세요' }),
  // 서버가 앞뒤 공백을 뺀 뒤 글자 수를 세므로 같은 순서로 맞춤
  detail: z.string().trim().max(REPORT_DETAIL_MAX, `상세 내용은 ${REPORT_DETAIL_MAX}자 이하여야 합니다`),
})

export type TReportFormInput = z.input<typeof reportSchema>
export type TReportFormOutput = z.output<typeof reportSchema>
