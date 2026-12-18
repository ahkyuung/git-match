import '@testing-library/jest-dom/vitest'

import { notifications } from '@mantine/notifications'
import { cleanup } from '@testing-library/react'
import { afterAll, afterEach, beforeAll } from 'vitest'

import { server } from './server'

// jsdom에 없는 브라우저 API. Mantine의 ScrollArea·Select가 호출함 (matchMedia는 jsdom이 제공)
class ResizeObserverStub implements ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

window.ResizeObserver = ResizeObserverStub
window.HTMLElement.prototype.scrollIntoView = () => {}

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))

afterEach(() => {
  cleanup()
  // 알림 저장소는 모듈 하나를 함께 쓰므로 지우지 않으면 다음 테스트 화면에 남음
  notifications.clean()
  server.resetHandlers()
})

afterAll(() => server.close())
