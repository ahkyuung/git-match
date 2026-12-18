import type { ValidationError } from 'class-validator'

import { toIssues } from './validation.pipe'

describe('toIssues', () => {
  it('필드 오류이면 path와 message 쌍으로 펼친다', () => {
    const errors: ValidationError[] = [{ property: 'bio', constraints: { maxLength: '소개는 300자까지 쓸 수 있습니다' } }]

    expect(toIssues(errors)).toEqual([{ path: 'bio', message: '소개는 300자까지 쓸 수 있습니다' }])
  })

  it('중첩 객체의 오류이면 path를 점으로 잇는다', () => {
    const errors: ValidationError[] = [{ property: 'profile', children: [{ property: 'region', constraints: { isIn: '지역을 골라 주세요' } }] }]

    expect(toIssues(errors)).toEqual([{ path: 'profile.region', message: '지역을 골라 주세요' }])
  })
})
