import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { User } from '../database/entities/user.entity'
import { DevLoginController } from './devLogin.controller'
import { DevLoginService } from './devLogin.service'

@Module({
  imports: [TypeOrmModule.forFeature([User])],
  controllers: [DevLoginController],
  providers: [DevLoginService],
})
export class DevLoginModule {}
