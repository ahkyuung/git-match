import { HttpStatus } from '@nestjs/common'
import { Test } from '@nestjs/testing'

import { MATCH_ID, MESSAGE_RESPONSE, USER_ID } from '../../test/constants/chat.constant'
import { ActiveUserGuard } from '../auth/activeUser.guard'
import { ChatController } from './chat.controller'
import { ChatService } from './chat.service'

describe('ChatController', () => {
  const chatService = { listMessages: jest.fn(), sendMessage: jest.fn(), markRead: jest.fn() }
  let controller: ChatController

  beforeEach(async () => {
    jest.resetAllMocks()
    const moduleRef = await Test.createTestingModule({
      controllers: [ChatController],
      providers: [{ provide: ChatService, useValue: chatService }],
    })
      .overrideGuard(ActiveUserGuard)
      .useValue({ canActivate: () => true })
      .compile()
    controller = moduleRef.get(ChatController)
  })

  it('목록 조회는 로그인한 사용자의 id와 beforeId·limit을 서비스에 넘기고 결과를 그대로 돌려준다', async () => {
    chatService.listMessages.mockResolvedValue([MESSAGE_RESPONSE])

    const response = await controller.list({ id: USER_ID }, MATCH_ID, { beforeId: 40, limit: 10 })

    expect(response).toEqual([MESSAGE_RESPONSE])
    expect(chatService.listMessages).toHaveBeenCalledWith(MATCH_ID, USER_ID, 40, 10)
  })

  it('전송은 로그인한 사용자를 보낸 사람으로 서비스에 넘기고 저장된 메시지를 돌려준다', async () => {
    chatService.sendMessage.mockResolvedValue(MESSAGE_RESPONSE)

    const response = await controller.send({ id: USER_ID }, MATCH_ID, { content: '안녕하세요' })

    expect(response).toBe(MESSAGE_RESPONSE)
    expect(chatService.sendMessage).toHaveBeenCalledWith(MATCH_ID, USER_ID, '안녕하세요')
  })

  it('읽음 처리는 로그인한 사용자의 id로 서비스를 부르고 204로 응답한다', async () => {
    await controller.markRead({ id: USER_ID }, MATCH_ID)

    expect(chatService.markRead).toHaveBeenCalledWith(MATCH_ID, USER_ID)
    expect(Reflect.getMetadata('__httpCode__', ChatController.prototype.markRead)).toBe(HttpStatus.NO_CONTENT)
  })

  it('온보딩을 마친 사용자만 쓰도록 ActiveUserGuard가 붙어 있다', () => {
    const guards: unknown[] = Reflect.getMetadata('__guards__', ChatController)

    expect(guards).toContain(ActiveUserGuard)
  })
})
