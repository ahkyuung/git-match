import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm'

import { Match } from './match.entity'
import { User } from './user.entity'

@Entity('messages')
@Index(['matchId', 'id'])
export class Message {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number

  @Column({ type: 'int', unsigned: true })
  matchId: number

  @ManyToOne(() => Match, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'match_id' })
  match: Match

  @Column({ type: 'int', unsigned: true })
  senderId: number

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sender_id' })
  sender: User

  @Column({ type: 'varchar', length: 1000 })
  content: string

  @Column({ type: 'datetime', nullable: true })
  readAt: Date | null

  @CreateDateColumn()
  createdAt: Date
}
