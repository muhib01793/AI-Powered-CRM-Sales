import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class DraftEmailDto {
  @ApiPropertyOptional({ example: 'Propose a demo next week', maxLength: 300 })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  purpose?: string;

  @ApiPropertyOptional({ enum: ['formal', 'friendly', 'brief'], default: 'friendly' })
  @IsOptional()
  @IsIn(['formal', 'friendly', 'brief'])
  tone?: 'formal' | 'friendly' | 'brief';
}
