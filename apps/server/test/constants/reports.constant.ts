import type { ArgumentMetadata } from '@nestjs/common'

import { ReportDto } from '../../src/reports/report.dto'

export const REPORTER_ID = 7
export const REPORT_TARGET_ID = 3
export const REPORT_METADATA: ArgumentMetadata = { type: 'body', metatype: ReportDto }
