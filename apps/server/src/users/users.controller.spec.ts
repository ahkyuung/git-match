import { ConfigService } from '@nestjs/config'
import { Test } from '@nestjs/testing'
import type { Response } from 'express'

import { USER } from '../../test/constants/users.constant'
import { ACCESS_TOKEN_COOKIE, REFRESH_COOKIE_PATH, REFRESH_TOKEN_COOKIE } from '../auth/auth.constant'
import { InterestsService } from '../interests/interests.service'
import { UsersController } from './users.controller'
import { UsersService } from './users.service'

describe('UsersController', () => {
  const usersService = { deleteAccount: jest.fn() }
  const interestsService = { replaceForUser: jest.fn() }
  const config = { get: jest.fn() }
  const response = { clearCookie: jest.fn() }
  let controller: UsersController

  beforeEach(async () => {
    jest.resetAllMocks()
    config.get.mockReturnValue('test')
    const moduleRef = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [
        { provide: UsersService, useValue: usersService },
        { provide: InterestsService, useValue: interestsService },
        { provide: ConfigService, useValue: config },
      ],
    }).compile()
    controller = moduleRef.get(UsersController)
  })

  describe('deleteAccount', () => {
    it('계정을 지운 뒤 인증 쿠키 두 개를 지운다', async () => {
      await controller.deleteAccount(USER, response as unknown as Response)

      expect(usersService.deleteAccount).toHaveBeenCalledWith(USER.id)
      expect(response.clearCookie).toHaveBeenCalledWith(ACCESS_TOKEN_COOKIE, expect.objectContaining({ path: '/', secure: false }))
      expect(response.clearCookie).toHaveBeenCalledWith(REFRESH_TOKEN_COOKIE, expect.objectContaining({ path: REFRESH_COOKIE_PATH, secure: false }))
    })

    it('운영 환경이면 Secure 속성으로 쿠키를 지운다', async () => {
      config.get.mockReturnValue('production')

      await controller.deleteAccount(USER, response as unknown as Response)

      expect(response.clearCookie).toHaveBeenCalledWith(ACCESS_TOKEN_COOKIE, expect.objectContaining({ secure: true }))
      expect(response.clearCookie).toHaveBeenCalledWith(REFRESH_TOKEN_COOKIE, expect.objectContaining({ secure: true }))
    })

    it('계정 삭제가 실패하면 쿠키를 지우지 않는다', async () => {
      usersService.deleteAccount.mockRejectedValue(new Error('삭제 실패'))

      await expect(controller.deleteAccount(USER, response as unknown as Response)).rejects.toThrow('삭제 실패')

      expect(response.clearCookie).not.toHaveBeenCalled()
    })
  })
})
