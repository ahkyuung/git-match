import { HttpException } from '@nestjs/common'

import { ERROR_STATUS, type IErrorIssue, type IErrorResponse, type TErrorCode } from './error.constant'

export class ApiException extends HttpException {
  constructor(
    readonly code: TErrorCode,
    message: string,
    readonly issues?: IErrorIssue[]
  ) {
    const body: IErrorResponse = { statusCode: ERROR_STATUS[code], code, message, ...(issues ? { issues } : {}) }
    super(body, ERROR_STATUS[code])
  }
}
