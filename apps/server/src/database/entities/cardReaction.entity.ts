import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm'

import type { TReactionType } from '../../common/domain.constant'
import { User } from './user.entity'

@Entity('card_reactions')
@Index(['actorId', 'targetId'], { unique: true })
@Index(['targetId'])
export class CardReaction {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number

  @Column({ type: 'int', unsigned: true })
  actorId: number

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'actor_id' })
  actor: User

  @Column({ type: 'int', unsigned: true })
  targetId: number

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'target_id' })
  target: User

  @Column({ type: 'varchar', length: 10 })
  type: TReactionType

  @CreateDateColumn()
  createdAt: Date
}
