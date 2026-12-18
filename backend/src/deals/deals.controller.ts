import { Body, Controller, Get, HttpCode, HttpStatus, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { DealsService } from './deals.service';
import { ChangeStageDto, CreateDealDto, ListDealsQueryDto, UpdateDealDto } from './dto/deal.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AuthenticatedUser } from '../common/auth/auth.types';

@ApiTags('deals')
@ApiBearerAuth()
@Controller('deals')
export class DealsController {
  constructor(private readonly deals: DealsService) {}

  @Get()
  list(@Query() query: ListDealsQueryDto, @CurrentUser() user: AuthenticatedUser) {
    return this.deals.list(query, user);
  }

  @Post()
  create(@Body() dto: CreateDealDto, @CurrentUser() user: AuthenticatedUser) {
    return this.deals.create(dto, user);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.deals.findOne(id, user);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateDealDto, @CurrentUser() user: AuthenticatedUser) {
    return this.deals.update(id, dto, user);
  }

  @Patch(':id/stage')
  changeStage(@Param('id') id: string, @Body() dto: ChangeStageDto, @CurrentUser() user: AuthenticatedUser) {
    return this.deals.changeStage(id, dto, user);
  }

  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  archive(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.deals.archive(id, user);
  }
}
