import { ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsOptional, IsString, IsUrl, MaxLength, MinLength } from 'class-validator';
import { PaginationQueryDto } from '../../common/utils/pagination';

export class ListCompaniesQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;
}

export class CreateCompanyDto {
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name: string;

  @ApiPropertyOptional({ example: 'https://acme.example' })
  @IsOptional()
  @IsUrl({ require_protocol: true })
  @MaxLength(255)
  website?: string;

  @ApiPropertyOptional({ example: 'Logistics' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  industry?: string;
}

export class UpdateCompanyDto extends PartialType(CreateCompanyDto) {}
