import type { EntityManager } from 'typeorm'

import { User } from '../database/entities/user.entity'

export const lockUsersInOrder = async (manager: EntityManager, userIds: number[]): Promise<Map<number, User>> => {
  const users = new Map<number, User>()
  // 좋아요 처리와 같은 순서(id 오름차순, 한 행씩)로 잠가야 서로 교착하지 않고 한 줄로 처리됨. 좋아요 쪽 잠금과 함께 고쳐야 함
  for (const id of userIds.toSorted((first, second) => first - second)) {
    const user = await manager.findOne(User, { where: { id }, select: { id: true, status: true }, lock: { mode: 'pessimistic_write' } })
    if (user) users.set(id, user)
  }

  return users
}
