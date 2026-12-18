import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm'

import { User } from './user.entity'

@Entity('refresh_tokens')
@Index(['userId'])
export class RefreshToken {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number

  @Column({ type: 'int', unsigned: true })
  userId: number

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User

  /** sha256 hex */
  @Column({ type: 'char', length: 64, unique: true })
  tokenHash: string

  @Column({ type: 'datetime' })
  expiresAt: Date

  @Column({ type: 'datetime', nullable: true })
  revokedAt: Date | null

  @CreateDateColumn()
  createdAt: Date
}
