import type { INestApplication } from '@nestjs/common'
import request from 'supertest'
import type { App } from 'supertest/types'
import { DataSource } from 'typeorm'

import { ENTITIES } from '../src/database/entities'
import { createTestApp } from './createTestApp'

describe('앱 기본 동작 (e2e)', () => {
  let app: INestApplication<App>

  beforeAll(async () => {
    app = await createTestApp()
  })

  afterAll(async () => {
    await app.close()
  })

  it('없는 경로이면 정해진 오류 모양의 404를 준다', async () => {
    const response = await request(app.getHttpServer()).get('/api/nope')

    expect(response.status).toBe(404)
    expect(response.body).toEqual({ statusCode: 404, code: 'NOT_FOUND', message: '찾을 수 없습니다' })
  })

  it('마이그레이션을 돌리면 모든 엔티티의 테이블이 생긴다', async () => {
    const dataSource = app.get(DataSource)

    const rows: { name: string }[] = await dataSource.query(
      'SELECT table_name AS name FROM information_schema.tables WHERE table_schema = DATABASE()'
    )

    const tableNames = rows.map(row => row.name)
    for (const metadata of dataSource.entityMetadatas) {
      expect(tableNames).toContain(metadata.tableName)
    }
    expect(dataSource.entityMetadatas).toHaveLength(ENTITIES.length)
  })
})
