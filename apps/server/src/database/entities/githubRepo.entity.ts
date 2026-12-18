import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm'

import { User } from './user.entity'

@Entity('github_repos')
@Index(['userId', 'githubRepoId'], { unique: true })
export class GithubRepo {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number

  @Column({ type: 'int', unsigned: true })
  userId: number

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User

  @Column({ type: 'varchar', length: 20 })
  githubRepoId: string

  @Column({ type: 'varchar', length: 100 })
  name: string

  @Column({ type: 'varchar', length: 400, nullable: true })
  description: string | null

  @Column({ type: 'varchar', length: 255 })
  url: string

  @Column({ type: 'varchar', length: 50, nullable: true })
  primaryLanguage: string | null

  @Column({ type: 'int', unsigned: true, default: 0 })
  stars: number

  @Column({ type: 'datetime', nullable: true })
  pushedAt: Date | null

  @Column({ type: 'boolean', default: false })
  isPinned: boolean

  @Column({ type: 'tinyint', unsigned: true, nullable: true })
  pinnedOrder: number | null
}
