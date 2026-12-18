import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsOptional } from 'class-validator';

export class DashboardQueryDto {
  @ApiPropertyOptional({ example: '2026-11-01', description: 'Start of the won-revenue window (default: 30 days before to)' })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ example: '2026-12-18', description: 'End of the window (default: now)' })
  @IsOptional()
  @IsDateString()
  to?: string;
}
