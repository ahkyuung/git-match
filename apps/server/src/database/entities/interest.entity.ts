import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm'

@Entity('interests')
export class Interest {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number

  @Column({ type: 'varchar', length: 30, unique: true })
  name: string
}
