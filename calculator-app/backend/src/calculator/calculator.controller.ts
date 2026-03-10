import { Body, Controller, Get, Post } from '@nestjs/common';
import { CalculatorService } from './calculator.service';

class CalculateDto {
  expression!: string;
}

@Controller('calculator')
export class CalculatorController {
  constructor(private readonly calculatorService: CalculatorService) {}

  @Post('calculate')
  async calculate(@Body() body: CalculateDto): Promise<{ result: number }> {
    const result = await this.calculatorService.calculateAndSave(body.expression);
    return { result };
  }

  @Get('history')
  async history() {
    return this.calculatorService.getHistory();
  }
}

