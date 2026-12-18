import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException, Logger } from '@nestjs/common'
import type { Response } from 'express'

import { ApiException } from './api.exception'
import { ERROR_CODE_MESSAGE, ERROR_STATUS, HTTP_STATUS_ERROR_CODE, type IErrorResponse, INTERNAL_ERROR_MESSAGE } from './error.constant'

export const toErrorResponse = (exception: unknown): IErrorResponse => {
  if (exception instanceof ApiException) {
    return {
      statusCode: exception.getStatus(),
      code: exception.code,
      message: exception.message,
      ...(exception.issues ? { issues: exception.issues } : {}),
    }
  }

  if (exception instanceof HttpException) {
    const code = HTTP_STATUS_ERROR_CODE[exception.getStatus()]
    // 413처럼 계약에 없는 상태 코드도 code에 정해진 상태 코드로 맞춰 보냄
    if (code) return { statusCode: ERROR_STATUS[code], code, message: ERROR_CODE_MESSAGE[code] ?? INTERNAL_ERROR_MESSAGE }
  }

  return { statusCode: ERROR_STATUS.INTERNAL, code: 'INTERNAL', message: INTERNAL_ERROR_MESSAGE }
}

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name)

  catch(exception: unknown, host: ArgumentsHost): void {
    const body = toErrorResponse(exception)
    if (body.code === 'INTERNAL') this.logger.error(exception instanceof Error ? (exception.stack ?? exception.message) : String(exception))

    host.switchToHttp().getResponse<Response>().status(body.statusCode).json(body)
  }
}
