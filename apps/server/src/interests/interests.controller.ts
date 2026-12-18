import { Controller, Get, Query } from '@nestjs/common'

import { InterestQueryDto } from './interestQuery.dto'
import { InterestsService } from './interests.service'

@Controller('interests')
export class InterestsController {
  constructor(private readonly interestsService: InterestsService) {}

  @Get()
  suggest(@Query() query: InterestQueryDto): Promise<string[]> {
    return this.interestsService.suggest(query.query ?? '')
  }
}
