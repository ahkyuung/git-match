import { Injectable } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'

import { ACCESS_TOKEN_TTL_SECONDS } from './auth.constant'
import type { IAuthUser } from './auth.interface'

interface IAccessTokenPayload {
  sub: number
}

@Injectable()
export class AccessTokenService {
  constructor(private readonly jwtService: JwtService) {}

  sign(userId: number): Promise<string> {
    const payload: IAccessTokenPayload = { sub: userId }
    return this.jwtService.signAsync(payload, { expiresIn: ACCESS_TOKEN_TTL_SECONDS })
  }

  async verify(token: string | undefined): Promise<IAuthUser | null> {
    if (!token) return null
    try {
      const payload = await this.jwtService.verifyAsync<IAccessTokenPayload>(token)
      return typeof payload.sub === 'number' ? { id: payload.sub } : null
    } catch {
      return null
    }
  }
}
