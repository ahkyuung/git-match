import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm'

import type { TReportReason } from '../../common/domain.constant'
import { User } from './user.entity'

@Entity('reports')
@Index(['reporterId', 'targetId'], { unique: true })
export class Report {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number

  @Column({ type: 'int', unsigned: true })
  reporterId: number

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'reporter_id' })
  reporter: User

  @Column({ type: 'int', unsigned: true })
  targetId: number

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'target_id' })
  target: User

  @Column({ type: 'varchar', length: 20 })
  reason: TReportReason

  @Column({ type: 'varchar', length: 500, default: '' })
  detail: string

  @CreateDateColumn()
  createdAt: Date
}
