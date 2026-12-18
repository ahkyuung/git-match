import { z } from 'zod'

import { MESSAGE_MAX } from '@/lib/domain.constant'

export const messageSchema = z.object({
  content: z.string().trim().min(1, '메시지를 입력해 주세요').max(MESSAGE_MAX, `메시지는 ${MESSAGE_MAX}자 이하여야 합니다`),
})

export type TMessageInput = z.infer<typeof messageSchema>
