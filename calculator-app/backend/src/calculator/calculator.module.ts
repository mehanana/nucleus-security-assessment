import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CalculatorController } from './calculator.controller';
import { CalculatorService } from './calculator.service';
import { Calculation } from './calculation.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Calculation])],
  controllers: [CalculatorController],
  providers: [CalculatorService],
})
export class CalculatorModule {}

