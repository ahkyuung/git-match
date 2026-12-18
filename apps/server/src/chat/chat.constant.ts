import { MESSAGE_MAX } from '../common/domain.constant'

export const MESSAGE_LIST_LIMIT_MIN = 1
export const MESSAGE_LIST_LIMIT_MAX = 50
export const MESSAGE_LIST_LIMIT_DEFAULT = 30

export const MESSAGE_LIST_LIMIT_MESSAGE = `limit은 ${MESSAGE_LIST_LIMIT_MIN}~${MESSAGE_LIST_LIMIT_MAX} 사이의 정수여야 합니다`
export const MESSAGE_BEFORE_ID_MESSAGE = 'beforeId는 1 이상의 정수여야 합니다'
export const MESSAGE_MATCH_ID_MESSAGE = 'matchId는 1 이상의 정수여야 합니다'
export const MESSAGE_CONTENT_TYPE_MESSAGE = '메시지 내용은 문자열이어야 합니다'
export const MESSAGE_CONTENT_LENGTH_MESSAGE = `메시지는 1~${MESSAGE_MAX}자로 입력해 주세요`
export const SOCKET_UNAUTHORIZED_MESSAGE = '로그인이 필요합니다'
export const SOCKET_ORIGIN_FORBIDDEN_MESSAGE = '허용되지 않은 출처입니다'

export const CHAT_NAMESPACE = '/chat'
export const USER_ROOM_PREFIX = 'user:'

export const SOCKET_MESSAGE_SEND_EVENT = 'message:send'
export const SOCKET_MESSAGE_NEW_EVENT = 'message:new'
export const SOCKET_MESSAGE_READ_EVENT = 'message:read'
export const SOCKET_MATCH_NEW_EVENT = 'match:new'
export const SOCKET_MATCH_CLOSED_EVENT = 'match:closed'

export const MESSAGE_SENT_EVENT = 'chat.message.sent'
export const MESSAGES_READ_EVENT = 'chat.messages.read'
