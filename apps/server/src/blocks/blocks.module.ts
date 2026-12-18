import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { Block } from '../database/entities/block.entity'
import { Profile } from '../database/entities/profile.entity'
import { MatchesModule } from '../matches/matches.module'
import { BlocksController } from './blocks.controller'
import { BlocksService } from './blocks.service'

@Module({
  imports: [TypeOrmModule.forFeature([Block, Profile]), MatchesModule],
  controllers: [BlocksController],
  providers: [BlocksService],
  exports: [BlocksService],
})
export class BlocksModule {}
