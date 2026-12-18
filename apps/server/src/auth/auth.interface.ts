import type { Request } from 'express'

export interface IAuthUser {
  id: number
}

export interface IAuthenticatedRequest extends Request {
  user: IAuthUser
}
