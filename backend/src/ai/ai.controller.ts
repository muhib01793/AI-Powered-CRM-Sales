import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AiService } from './ai.service';
import { DraftEmailDto } from './dto/ai.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AuthenticatedUser } from '../common/auth/auth.types';

@ApiTags('ai')
@ApiBearerAuth()
@Controller('ai')
export class AiController {
  constructor(private readonly ai: AiService) {}

  @Get('status')
  status() {
    return this.ai.status();
  }

  /** Calling this again regenerates the summary. Nothing is saved to the lead. */
  @Post('leads/:id/summary')
  @HttpCode(HttpStatus.OK)
  summary(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.ai.summarizeLead(id, user);
  }

  /** Returns an editable subject and body. Nothing is sent. */
  @Post('leads/:id/email-draft')
  @HttpCode(HttpStatus.OK)
  emailDraft(@Param('id') id: string, @Body() dto: DraftEmailDto, @CurrentUser() user: AuthenticatedUser) {
    return this.ai.draftEmail(id, dto, user);
  }
}
