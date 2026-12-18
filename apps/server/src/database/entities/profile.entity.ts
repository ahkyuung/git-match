import { Column, CreateDateColumn, Entity, JoinColumn, OneToOne, PrimaryColumn, UpdateDateColumn } from 'typeorm'

import { GENDERS, type TGender, type TRegion } from '../../common/domain.constant'
import { User } from './user.entity'

@Entity('profiles')
export class Profile {
  @PrimaryColumn({ type: 'int', unsigned: true })
  userId: number

  @OneToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User

  @Column({ type: 'varchar', length: 20 })
  displayName: string

  @Column({ type: 'varchar', length: 20 })
  gender: TGender

  @Column({ type: 'set', enum: GENDERS })
  preferredGenders: TGender[]

  @Column({ type: 'smallint', unsigned: true })
  birthYear: number

  @Column({ type: 'varchar', length: 20 })
  region: TRegion

  @Column({ type: 'varchar', length: 300, default: '' })
  bio: string

  @Column({ type: 'tinyint', unsigned: true })
  ageMin: number

  @Column({ type: 'tinyint', unsigned: true })
  ageMax: number

  @Column({ type: 'boolean', default: false })
  isSameRegionOnly: boolean

  @CreateDateColumn()
  createdAt: Date

  @UpdateDateColumn()
  updatedAt: Date
}
