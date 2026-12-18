import { JwtModule, JwtService } from '@nestjs/jwt'
import { Test } from '@nestjs/testing'

import { TEST_ENV } from '../../test/testEnv.constant'
import { AccessTokenService } from './accessToken.service'

describe('AccessTokenService', () => {
  let service: AccessTokenService
  let jwtService: JwtService

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: TEST_ENV.JWT_ACCESS_SECRET })],
      providers: [AccessTokenService],
    }).compile()
    service = moduleRef.get(AccessTokenService)
    jwtService = moduleRef.get(JwtService)
  })

  it('서명한 토큰을 검증하면 같은 사용자 id를 돌려준다', async () => {
    const token = await service.sign(42)

    await expect(service.verify(token)).resolves.toEqual({ id: 42 })
  })

  it('토큰이 없으면 null을 돌려준다', async () => {
    await expect(service.verify(undefined)).resolves.toBeNull()
  })

  it('다른 비밀 값으로 서명한 토큰이면 null을 돌려준다', async () => {
    const forged = await jwtService.signAsync({ sub: 42 }, { secret: 'x'.repeat(32) })

    await expect(service.verify(forged)).resolves.toBeNull()
  })

  it('만료된 토큰이면 null을 돌려준다', async () => {
    const expired = await jwtService.signAsync({ sub: 42 }, { expiresIn: -1 })

    await expect(service.verify(expired)).resolves.toBeNull()
  })

  it('sub가 숫자가 아닌 토큰이면 null을 돌려준다', async () => {
    const malformed = await jwtService.signAsync({ sub: 'abc' })

    await expect(service.verify(malformed)).resolves.toBeNull()
  })
})
