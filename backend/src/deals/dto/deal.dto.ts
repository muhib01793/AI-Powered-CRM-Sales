import { ApiProperty, ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { DealStage } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsDateString, IsEnum, IsNumber, IsOptional, IsString, Max, MaxLength, MinLength, Min } from 'class-validator';
import { PaginationQueryDto } from '../../common/utils/pagination';

export class CreateDealDto {
  @ApiProperty({ example: 'Annual support contract' })
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  title: string;

  @ApiProperty({ example: 12000.5, description: 'Estimated value in the workspace currency' })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999999999999)
  value: number;

  @ApiProperty({ description: 'The lead this deal belongs to' })
  @IsString()
  leadId: string;

  @ApiPropertyOptional({ description: 'Defaults to the lead company' })
  @IsOptional()
  @IsString()
  companyId?: string;

  @ApiPropertyOptional({ description: 'Defaults to the lead contact' })
  @IsOptional()
  @IsString()
  contactId?: string;

  @ApiPropertyOptional({ enum: DealStage, default: DealStage.NEW_OPPORTUNITY })
  @IsOptional()
  @IsEnum(DealStage)
  stage?: DealStage;

  @ApiPropertyOptional({ example: '2027-03-31' })
  @IsOptional()
  @IsDateString()
  expectedCloseDate?: string;
}

/**
 * Stage and lead links are not editable here. Stage changes go through
 * PATCH /deals/:id/stage so history is always recorded.
 */
export class UpdateDealDto extends PartialType(OmitType(CreateDealDto, ['stage', 'leadId'] as const)) {}

export class ChangeStageDto {
  @ApiProperty({ enum: DealStage })
  @IsEnum(DealStage)
  stage: DealStage;
}

export class ListDealsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ enum: DealStage })
  @IsOptional()
  @IsEnum(DealStage)
  stage?: DealStage;

  @ApiPropertyOptional({ description: 'Admin only: filter by owner user ID' })
  @IsOptional()
  @IsString()
  ownerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  leadId?: string;
}
