import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Calculation } from './calculation.entity';

type TokenType = 'number' | 'operator' | 'paren' | 'identifier';

interface Token {
  type: TokenType;
  value: string;
}

@Injectable()
export class CalculatorService {
  constructor(
    @InjectRepository(Calculation)
    private readonly calculationRepository: Repository<Calculation>,
  ) {}

  async calculateAndSave(expression: string): Promise<number> {
    if (!expression || typeof expression !== 'string') {
      throw new BadRequestException('Expression is required');
    }

    const trimmed = expression.trim();
    if (!trimmed) {
      throw new BadRequestException('Expression is empty');
    }

    const result = this.evaluateExpression(trimmed);

    const calculation = this.calculationRepository.create({
      expression: trimmed,
      result,
    });
    await this.calculationRepository.save(calculation);

    return result;
  }

  async getHistory(): Promise<Calculation[]> {
    return this.calculationRepository.find({
      order: { createdAt: 'DESC' },
    });
  }

  private evaluateExpression(expression: string): number {
    const tokens = this.tokenize(expression);
    const parser = new ExpressionParser(tokens);
    const result = parser.parseExpression();

    if (!parser.isAtEnd()) {
      throw new BadRequestException('Invalid expression');
    }

    if (!Number.isFinite(result)) {
      throw new BadRequestException('Result is not finite');
    }

    return result;
  }

  private tokenize(input: string): Token[] {
    const tokens: Token[] = [];
    let i = 0;

    while (i < input.length) {
      const ch = input[i];

      if (/\s/.test(ch)) {
        i += 1;
        continue;
      }

      if (/[0-9.]/.test(ch)) {
        let numStr = ch;
        i += 1;
        while (i < input.length && /[0-9.]/.test(input[i])) {
          numStr += input[i];
          i += 1;
        }
        if (numStr.split('.').length > 2 || numStr === '.') {
          throw new BadRequestException('Invalid number in expression');
        }
        tokens.push({ type: 'number', value: numStr });
        continue;
      }

      if (/[a-zA-Z]/.test(ch)) {
        let ident = ch;
        i += 1;
        while (i < input.length && /[a-zA-Z]/.test(input[i])) {
          ident += input[i];
          i += 1;
        }
        tokens.push({ type: 'identifier', value: ident.toLowerCase() });
        continue;
      }

      if ('+-*/^'.includes(ch)) {
        tokens.push({ type: 'operator', value: ch });
        i += 1;
        continue;
      }

      if (ch === '(' || ch === ')') {
        tokens.push({ type: 'paren', value: ch });
        i += 1;
        continue;
      }

      throw new BadRequestException(`Unexpected character: ${ch}`);
    }

    return tokens;
  }
}

class ExpressionParser {
  private index = 0;

  constructor(private readonly tokens: Token[]) {}

  parseExpression(): number {
    return this.parseAddSub();
  }

  isAtEnd(): boolean {
    return this.index >= this.tokens.length;
  }

  private current(): Token | null {
    return this.tokens[this.index] ?? null;
  }

  private consume(): Token {
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    return this.tokens[this.index++]!;
  }

  private matchOperator(...ops: string[]): boolean {
    const token = this.current();
    if (token && token.type === 'operator' && ops.includes(token.value)) {
      this.consume();
      return true;
    }
    return false;
  }

  // expression -> add/sub
  private parseAddSub(): number {
    let value = this.parseMulDiv();

    // left-associative + and -
    // e.g. 1 - 2 - 3 = (1 - 2) - 3
    while (true) {
      if (this.matchOperator('+')) {
        const right = this.parseMulDiv();
        value += right;
      } else if (this.matchOperator('-')) {
        const right = this.parseMulDiv();
        value -= right;
      } else {
        break;
      }
    }

    return value;
  }

  // term -> mul/div
  private parseMulDiv(): number {
    let value = this.parseExponent();

    while (true) {
      if (this.matchOperator('*')) {
        const right = this.parseExponent();
        value *= right;
      } else if (this.matchOperator('/')) {
        const right = this.parseExponent();
        if (right === 0) {
          throw new BadRequestException('Division by zero');
        }
        value /= right;
      } else {
        break;
      }
    }

    return value;
  }

  // exponent -> unary ('^' exponent)?  (right-associative)
  private parseExponent(): number {
    const base = this.parseUnary();

    if (this.matchOperator('^')) {
      const exponent = this.parseExponent();
      return base ** exponent;
    }

    return base;
  }

  // unary -> ('+' | '-' | 'sqrt') unary | primary
  private parseUnary(): number {
    const token = this.current();

    if (token && token.type === 'operator' && token.value === '+') {
      this.consume();
      return this.parseUnary();
    }

    if (token && token.type === 'operator' && token.value === '-') {
      this.consume();
      return -this.parseUnary();
    }

    if (token && token.type === 'identifier' && token.value === 'sqrt') {
      this.consume();
      const value = this.parseUnary();
      if (value < 0) {
        throw new BadRequestException('Square root of negative number');
      }
      return Math.sqrt(value);
    }

    return this.parsePrimary();
  }

  // primary -> number | '(' expression ')'
  private parsePrimary(): number {
    const token = this.current();

    if (!token) {
      throw new BadRequestException('Unexpected end of expression');
    }

    if (token.type === 'number') {
      this.consume();
      return Number(token.value);
    }

    if (token.type === 'paren' && token.value === '(') {
      this.consume();
      const value = this.parseExpression();
      const next = this.current();
      if (!next || next.type !== 'paren' || next.value !== ')') {
        throw new BadRequestException('Missing closing parenthesis');
      }
      this.consume();
      return value;
    }

    throw new BadRequestException('Invalid expression');
  }
}

