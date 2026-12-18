import type { CSSProperties } from 'react'

export const MESSAGE_LIST_HEIGHT = 420

// Shift+Enter로 넣은 줄바꿈을 그대로 보여주고, 띄어쓰기 없는 긴 글이 말풍선 밖으로 나가지 않게 함
export const MESSAGE_CONTENT_STYLE = { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' } as const satisfies CSSProperties
