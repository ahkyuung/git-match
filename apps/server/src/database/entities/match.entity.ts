import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm'

import type { TMatchStatus } from '../../common/domain.constant'
import { User } from './user.entity'

@Entity('matches')
@Index(['userAId', 'userBId'], { unique: true })
@Index(['userBId'])
export class Match {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number

  /** 두 사람 중 id가 작은 쪽. 한 쌍이 한 행만 갖게 하려는 것 */
  @Column({ type: 'int', unsigned: true })
  userAId: number

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_a_id' })
  userA: User

  @Column({ type: 'int', unsigned: true })
  userBId: number

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_b_id' })
  userB: User

  @Column({ type: 'varchar', length: 10, default: 'active' })
  status: TMatchStatus

  @Column({ type: 'datetime', nullable: true })
  lastMessageAt: Date | null

  @CreateDateColumn()
  createdAt: Date

  @Column({ type: 'datetime', nullable: true })
  closedAt: Date | null
}
