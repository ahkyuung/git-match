import { ValidationPipe } from '@nestjs/common'
import type { ValidationError } from 'class-validator'

import { ApiException } from './api.exception'
import { type IErrorIssue, INVALID_INPUT_MESSAGE } from './error.constant'

export const toIssues = (errors: ValidationError[], parentPath = ''): IErrorIssue[] =>
  errors.flatMap(error => {
    const path = parentPath ? `${parentPath}.${error.property}` : error.property
    const own = Object.values(error.constraints ?? {}).map(message => ({ path, message }))
    return [...own, ...toIssues(error.children ?? [], path)]
  })

export const createValidationPipe = (): ValidationPipe =>
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: errors => new ApiException('INVALID_INPUT', INVALID_INPUT_MESSAGE, toIssues(errors)),
  })
