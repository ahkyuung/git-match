import type { TErrorCode } from '@/lib/api/api.constant'
import { MESSAGE_MAX } from '@/lib/domain.constant'
import type { Nullable } from '@/lib/types'

import type { TMessageInput } from './chat.schema'

export const CHAT_NAMESPACE = '/chat'
export const CHAT_SOCKET_PATH = '/socket.io'

// 서버가 연결을 거부할 때 connect_error의 message에 오류 코드를 그대로 실어 보냄
export const SOCKET_UNAUTHORIZED_MESSAGE: TErrorCode = 'UNAUTHORIZED'

export const MESSAGE_PAGE_SIZE = 30
export const LATEST_PAGE_CURSOR: Nullable<number> = null

// 한도에 가까워졌을 때만 글자 수를 보여줌
export const MESSAGE_COUNTER_MIN = MESSAGE_MAX - 100

export const MESSAGE_FORM_DEFAULT_VALUES = { content: '' } as const satisfies TMessageInput
