import { Global, Module } from '@nestjs/common'

import { Clock } from './clock'
import { TokenCipher } from './tokenCipher'

@Global()
@Module({
  providers: [Clock, TokenCipher],
  exports: [Clock, TokenCipher],
})
export class CommonModule {}
