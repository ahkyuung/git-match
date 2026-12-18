import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm'

import type { TUserStatus } from '../../common/domain.constant'

@Entity('users')
export class User {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number

  @Column({ type: 'varchar', length: 20, unique: true })
  githubId: string

  @Column({ type: 'varchar', length: 39 })
  githubLogin: string

  @Column({ type: 'varchar', length: 255 })
  avatarUrl: string

  @Column({ type: 'text', nullable: true, select: false })
  githubTokenEncrypted: string | null

  @Column({ type: 'varchar', length: 20, default: 'onboarding' })
  status: TUserStatus

  @Column({ type: 'datetime', nullable: true })
  lastSyncedAt: Date | null

  @CreateDateColumn()
  createdAt: Date

  @UpdateDateColumn()
  updatedAt: Date
}
