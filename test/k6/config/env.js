// Variáveis de ambiente: podem ser sobrescritas com -e NOME=valor na linha de comando do k6.
export const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';
export const ADMIN_EMAIL = __ENV.ADMIN_EMAIL || 'admin@ecommerce.local';
export const ADMIN_PASSWORD = __ENV.ADMIN_PASSWORD || '123456';
export const USER_PASSWORD = __ENV.USER_PASSWORD || 'Senha@123';

// Think time (em segundos) entre as ações do usuário.
export const THINK_TIME_MIN = Number(__ENV.THINK_TIME_MIN || 1);
export const THINK_TIME_MAX = Number(__ENV.THINK_TIME_MAX || 2);

// Intensidade da carga.
export const MAX_VUS = Number(__ENV.MAX_VUS || 50);
export const MAX_RATE = Number(__ENV.MAX_RATE || 15);
