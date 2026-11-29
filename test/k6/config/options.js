import { MAX_VUS, MAX_RATE } from './env.js';

// SLO: latência de até 400 ms.
const SLO_LATENCIA = 'p(95)<400';

export const options = {
  scenarios: {
    // Modelo FECHADO: a carga é definida pela quantidade de usuários virtuais (VUs).
    // Um VU só começa uma nova iteração depois de terminar a anterior.
    modelo_fechado: {
      executor: 'ramping-vus',
      exec: 'jornadaDeCompra',
      startVUs: 0,
      stages: [
        { duration: '30s', target: Math.ceil(MAX_VUS / 3) }, // ramp-up
        { duration: '30s', target: MAX_VUS },                 // ramp-up
        { duration: '1m', target: MAX_VUS },                  // carga constante
        { duration: '30s', target: 0 },                       // ramp-down
      ],
      gracefulRampDown: '10s',
      tags: { modelo: 'fechado' },
    },

    // Modelo ABERTO: a carga é definida pelo throughput (iterações iniciadas por segundo),
    // independentemente de as iterações anteriores já terem terminado.
    modelo_aberto: {
      executor: 'ramping-arrival-rate',
      exec: 'jornadaDeCompra',
      startTime: '2m40s', // começa depois que o modelo fechado termina
      timeUnit: '1s',
      startRate: 0,
      preAllocatedVUs: 100,
      maxVUs: 400,
      stages: [
        { duration: '30s', target: Math.ceil(MAX_RATE / 3) }, // ramp-up
        { duration: '30s', target: MAX_RATE },                // ramp-up
        { duration: '1m', target: MAX_RATE },                 // throughput constante
        { duration: '30s', target: 0 },                       // ramp-down
      ],
      tags: { modelo: 'aberto' },
    },
  },

  thresholds: {
    // SLO geral e por endpoint
    http_req_duration: [SLO_LATENCIA],
    'http_req_duration{modelo:fechado}': [SLO_LATENCIA],
    'http_req_duration{modelo:aberto}': [SLO_LATENCIA],
    'http_req_duration{endpoint:login}': [SLO_LATENCIA],
    'http_req_duration{endpoint:listar_produtos}': [SLO_LATENCIA],
    'http_req_duration{endpoint:buscar_produtos}': [SLO_LATENCIA],
    'http_req_duration{endpoint:adicionar_carrinho}': [SLO_LATENCIA],
    'http_req_duration{endpoint:criar_pedido}': [SLO_LATENCIA],
    'http_req_duration{endpoint:listar_pedidos}': [SLO_LATENCIA],

    // Taxa de erro geral e por endpoint
    http_req_failed: ['rate<0.01'],
    'http_req_failed{modelo:fechado}': ['rate<0.01'],
    'http_req_failed{modelo:aberto}': ['rate<0.01'],
    'http_req_failed{endpoint:criar_pedido}': ['rate<0.01'],
    'http_req_failed{endpoint:listar_pedidos}': ['rate<0.01'],

    // Checks
    checks: ['rate>0.95'],

    // Métricas customizadas
    duracao_jornada_compra: ['p(95)<20000'], // inclui o think time da jornada
    duracao_checkout: [SLO_LATENCIA],
    pedidos_criados_com_sucesso: ['rate>0.95'],
    usuarios_cadastrados: ['count>0'],
  },
};
