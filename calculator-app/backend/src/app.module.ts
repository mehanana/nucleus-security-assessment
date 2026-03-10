import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import * as fs from 'fs';
import * as path from 'path';
import { CalculatorModule } from './calculator/calculator.module';
import { Calculation } from './calculator/calculation.entity';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const dbPath = configService.get<string>('DB_PATH') || './db/database.sqlite';
        fs.mkdirSync(path.dirname(dbPath), { recursive: true });

        return {
          type: 'better-sqlite3' as const,
          database: dbPath,
          entities: [Calculation],
          synchronize: true,
        };
      },
    }),
    CalculatorModule,
  ],
})
export class AppModule {}

