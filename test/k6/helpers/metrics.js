import { Counter, Rate, Trend } from 'k6/metrics';

// Métricas customizadas
export const duracaoJornadaCompra = new Trend('duracao_jornada_compra', true); // tempo total da jornada (ms)
export const duracaoCheckout = new Trend('duracao_checkout', true);            // tempo do POST /orders (ms)
export const pedidosCriadosComSucesso = new Rate('pedidos_criados_com_sucesso'); // % de pedidos criados
export const usuariosCadastrados = new Counter('usuarios_cadastrados');          // total de usuários criados
