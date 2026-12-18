import { createHash } from 'node:crypto'
import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import { IsNull } from 'typeorm'

import { FOURTEEN_DAYS_MS, NOW } from '../../test/constants/auth.constant'
import { Clock } from '../common/clock'
import { RefreshToken } from '../database/entities/refreshToken.entity'
import { RefreshTokenService } from './refreshToken.service'

const sha256 = (value: string): string => createHash('sha256').update(value).digest('hex')
const addMs = (date: Date, ms: number): Date => new Date(date.getTime() + ms)

describe('RefreshTokenService', () => {
  const repository = { insert: jest.fn(), findOne: jest.fn(), update: jest.fn() }
  const clock = { now: jest.fn() }
  let service: RefreshTokenService

  const storedToken = (overrides: Partial<RefreshToken> = {}): Partial<RefreshToken> => ({
    id: 5,
    userId: 7,
    tokenHash: sha256('old-raw'),
    expiresAt: addMs(NOW, FOURTEEN_DAYS_MS),
    revokedAt: null,
    ...overrides,
  })

  beforeEach(async () => {
    jest.resetAllMocks()
    clock.now.mockReturnValue(NOW)
    repository.update.mockResolvedValue({ affected: 1 })
    const moduleRef = await Test.createTestingModule({
      providers: [RefreshTokenService, { provide: getRepositoryToken(RefreshToken), useValue: repository }, { provide: Clock, useValue: clock }],
    }).compile()
    service = moduleRef.get(RefreshTokenService)
  })

  describe('issue', () => {
    it('발급하면 원문 대신 sha256 hex만 14일 만료로 저장한다', async () => {
      const rawToken = await service.issue(7)

      expect(repository.insert).toHaveBeenCalledTimes(1)
      expect(repository.insert).toHaveBeenCalledWith({
        userId: 7,
        tokenHash: sha256(rawToken),
        expiresAt: addMs(NOW, FOURTEEN_DAYS_MS),
        revokedAt: null,
      })
      expect(JSON.stringify(repository.insert.mock.calls)).not.toContain(rawToken)
    })

    it('발급할 때마다 무작위 32바이트의 서로 다른 토큰을 돌려준다', async () => {
      const first = await service.issue(7)
      const second = await service.issue(7)

      expect(Buffer.from(first, 'base64url')).toHaveLength(32)
      expect(second).not.toBe(first)
    })
  })

  describe('rotate', () => {
    it('유효한 토큰이면 그 토큰을 폐기하고 같은 사용자의 새 토큰을 돌려준다', async () => {
      repository.findOne.mockResolvedValue(storedToken())

      const result = await service.rotate('old-raw')

      expect(repository.findOne).toHaveBeenCalledWith({ where: { tokenHash: sha256('old-raw') } })
      expect(repository.update).toHaveBeenCalledWith({ id: 5, revokedAt: IsNull() }, { revokedAt: NOW })
      expect(result.userId).toBe(7)
      expect(result.refreshToken).not.toBe('old-raw')
      expect(repository.insert).toHaveBeenCalledWith(expect.objectContaining({ userId: 7, tokenHash: sha256(result.refreshToken) }))
    })

    it('모르는 토큰이면 아무것도 바꾸지 않고 UNAUTHORIZED를 던진다', async () => {
      repository.findOne.mockResolvedValue(null)

      await expect(service.rotate('unknown')).rejects.toMatchObject({ code: 'UNAUTHORIZED' })

      expect(repository.update).not.toHaveBeenCalled()
      expect(repository.insert).not.toHaveBeenCalled()
    })

    it.each([
      [1, true],
      [0, false],
      [-1, false],
    ])('만료까지 %ims 남았으면 회전 성공 여부는 %s다', async (remainingMs, isRotated) => {
      repository.findOne.mockResolvedValue(storedToken({ expiresAt: addMs(NOW, remainingMs) }))

      const result = await service.rotate('old-raw').then(
        () => true,
        error => error.code
      )

      expect(result).toBe(isRotated ? true : 'UNAUTHORIZED')
      expect(repository.insert).toHaveBeenCalledTimes(isRotated ? 1 : 0)
    })

    it.each([
      [0, false],
      [9_999, false],
      [10_000, false],
      [10_001, true],
      [60_000, true],
    ])('폐기된 지 %ims 지난 토큰이 다시 오면 401을 주고 전체 폐기 여부는 %s다', async (elapsedMs, isAllRevoked) => {
      repository.findOne.mockResolvedValue(storedToken({ revokedAt: addMs(NOW, -elapsedMs) }))

      await expect(service.rotate('old-raw')).rejects.toMatchObject({ code: 'UNAUTHORIZED' })

      expect(repository.insert).not.toHaveBeenCalled()
      if (isAllRevoked) {
        expect(repository.update).toHaveBeenCalledTimes(1)
        expect(repository.update).toHaveBeenCalledWith({ userId: 7, revokedAt: IsNull() }, { revokedAt: NOW })
      } else {
        expect(repository.update).not.toHaveBeenCalled()
      }
    })

    it('조회와 폐기 사이에 다른 요청이 먼저 폐기했으면 새 토큰 없이 401만 준다', async () => {
      repository.findOne.mockResolvedValue(storedToken())
      repository.update.mockResolvedValue({ affected: 0 })

      await expect(service.rotate('old-raw')).rejects.toMatchObject({ code: 'UNAUTHORIZED' })

      expect(repository.update).toHaveBeenCalledTimes(1)
      expect(repository.insert).not.toHaveBeenCalled()
    })
  })

  describe('revoke', () => {
    it('토큰을 주면 해시로 찾아 아직 살아 있는 행만 폐기한다', async () => {
      await service.revoke('old-raw')

      expect(repository.update).toHaveBeenCalledWith({ tokenHash: sha256('old-raw'), revokedAt: IsNull() }, { revokedAt: NOW })
    })
  })

  describe('revokeAllForUser', () => {
    it('사용자 id를 주면 그 사용자의 살아 있는 토큰을 모두 폐기한다', async () => {
      await service.revokeAllForUser(7)

      expect(repository.update).toHaveBeenCalledWith({ userId: 7, revokedAt: IsNull() }, { revokedAt: NOW })
    })
  })
})
