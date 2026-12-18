import type { INestApplicationContext } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { IoAdapter } from '@nestjs/platform-socket.io'
import type { Server } from 'socket.io'

import { TEST_ENV } from '../../test/testEnv.constant'
import { ChatIoAdapter } from './chatIo.adapter'

describe('ChatIoAdapter', () => {
  const config = { get: jest.fn() }
  const app = { get: jest.fn() } as unknown as INestApplicationContext & { get: jest.Mock }
  const createdServer = {} as Server
  let createIOServer: jest.SpyInstance

  beforeEach(() => {
    jest.resetAllMocks()
    jest.restoreAllMocks()
    app.get.mockReturnValue(config)
    config.get.mockReturnValue(TEST_ENV.WEB_ORIGIN)
    createIOServer = jest.spyOn(IoAdapter.prototype, 'createIOServer').mockReturnValue(createdServer)
  })

  it('소켓 서버를 만들 때 환경변수의 WEB_ORIGIN만 허용하고 쿠키를 받는 CORS 설정을 넣는다', () => {
    const adapter = new ChatIoAdapter(app)

    const server = adapter.createIOServer(0)

    expect(server).toBe(createdServer)
    expect(app.get).toHaveBeenCalledWith(ConfigService)
    expect(config.get).toHaveBeenCalledWith('WEB_ORIGIN', { infer: true })
    expect(createIOServer).toHaveBeenCalledWith(0, { cors: { origin: TEST_ENV.WEB_ORIGIN, credentials: true } })
  })

  it('게이트웨이가 준 옵션은 유지하되 CORS 설정은 환경변수 값으로 덮어쓴다', () => {
    const adapter = new ChatIoAdapter(app)

    adapter.createIOServer(0, { path: '/socket.io', cors: { origin: '*' } } as never)

    expect(createIOServer).toHaveBeenCalledWith(0, { path: '/socket.io', cors: { origin: TEST_ENV.WEB_ORIGIN, credentials: true } })
  })
})
