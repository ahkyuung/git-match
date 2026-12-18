import { Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm'

import { Interest } from './interest.entity'
import { User } from './user.entity'

@Entity('user_interests')
@Index(['interestId'])
export class UserInterest {
  @PrimaryColumn({ type: 'int', unsigned: true })
  userId: number

  @PrimaryColumn({ type: 'int', unsigned: true })
  interestId: number

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User

  @ManyToOne(() => Interest, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'interest_id' })
  interest: Interest
}
