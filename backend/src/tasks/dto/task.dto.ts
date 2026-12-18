import { ApiProperty, ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { TaskStatus } from '@prisma/client';
import { IsDateString, IsEnum, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { PaginationQueryDto } from '../../common/utils/pagination';

export class CreateTaskDto {
  @ApiProperty({ example: 'Call Sara about the proposal' })
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @ApiProperty({ example: '2027-01-15T10:00:00.000Z' })
  @IsDateString()
  dueDate: string;

  @ApiPropertyOptional({ description: 'Assignee user ID. Reps may only assign to themselves.' })
  @IsOptional()
  @IsString()
  assigneeId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  leadId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  dealId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  contactId?: string;
}

export class UpdateTaskDto extends PartialType(OmitType(CreateTaskDto, ['leadId', 'dealId', 'contactId'] as const)) {
  @ApiPropertyOptional({ enum: TaskStatus })
  @IsOptional()
  @IsEnum(TaskStatus)
  status?: TaskStatus;
}

export class ListTasksQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: TaskStatus })
  @IsOptional()
  @IsEnum(TaskStatus)
  status?: TaskStatus;

  @ApiPropertyOptional({ enum: ['all', 'upcoming', 'overdue'], default: 'all' })
  @IsOptional()
  @IsIn(['all', 'upcoming', 'overdue'])
  view?: 'all' | 'upcoming' | 'overdue' = 'all';

  @ApiPropertyOptional({ description: 'Admin only: filter by assignee' })
  @IsOptional()
  @IsString()
  assigneeId?: string;
}
