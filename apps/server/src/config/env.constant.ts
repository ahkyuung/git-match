export const NODE_ENVS = ['development', 'test', 'production'] as const
export type TNodeEnv = (typeof NODE_ENVS)[number]

/** AES-256 키는 32바이트이고 base64로 44자 */
export const ENCRYPTION_KEY_BASE64_LENGTH = 44
export const JWT_SECRET_MIN_LENGTH = 32
