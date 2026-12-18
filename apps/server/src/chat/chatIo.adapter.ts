import type { INestApplicationContext } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { IoAdapter } from '@nestjs/platform-socket.io'
import type { Server, ServerOptions } from 'socket.io'

import type { Env } from '../config/env'

export class ChatIoAdapter extends IoAdapter {
  private readonly webOrigin: string

  constructor(app: INestApplicationContext) {
    super(app)
    this.webOrigin = app.get<ConfigService<Env, true>>(ConfigService).get('WEB_ORIGIN', { infer: true })
  }

  override createIOServer(port: number | undefined, options?: ServerOptions): Server {
    // 게이트웨이 데코레이터의 옵션은 환경변수를 읽기 전에 정해지므로 허용 출처는 서버를 만드는 이 자리에서 넣음
    const corsOptions: Partial<ServerOptions> = { ...options, cors: { origin: this.webOrigin, credentials: true } }
    // 소켓 서버는 일부 옵션만 받아도 되는데 어댑터의 매개변수 타입은 전체 옵션을 요구함
    return super.createIOServer(port, corsOptions as ServerOptions)
  }
}
