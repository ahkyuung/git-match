import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm'

import { User } from './user.entity'

@Entity('user_languages')
@Index(['userId', 'name'], { unique: true })
export class UserLanguage {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number

  @Column({ type: 'int', unsigned: true })
  userId: number

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User

  @Column({ type: 'varchar', length: 50 })
  name: string

  /** bigint는 드라이버가 문자열로 돌려줌 */
  @Column({ type: 'bigint', unsigned: true })
  bytes: string

  /** 0~100, decimal은 드라이버가 문자열로 돌려줌 */
  @Column({ type: 'decimal', precision: 5, scale: 2 })
  percentage: string
}
