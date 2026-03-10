import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity()
export class Calculation {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  expression!: string;

  @Column('float')
  result!: number;

  @CreateDateColumn()
  createdAt!: Date;
}

