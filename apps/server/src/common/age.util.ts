// 서버 시간대가 바뀌어도 연말에 나이가 달라지지 않게 UTC 연도로 고정함
export const calculateAge = (birthYear: number, now: Date): number => now.getUTCFullYear() - birthYear
