import { MAX_VUS, MAX_RATE } from './env.js';

// SLO (valores esperados para todos os endpoints da API):
// - latência/duração média das requests de até 400 ms
// - até 1% de erros
const SLO_LATENCIA = 'avg<400';
const SLO_ERROS = 'rate<0.01';

// Endpoints exercitados pelo teste (valor da tag "endpoint" de cada request)
const ENDPOINTS = [
  'cadastro',            // POST /auth/register
  'login',               // POST /auth/login
  'listar_produtos',     // GET  /products
  'buscar_produtos',     // GET  /search/products
  'criar_produto',       // POST /products
  'adicionar_carrinho',  // POST /cart/items
  'criar_pedido',        // POST /orders
  'listar_pedidos',      // GET  /orders
];

// Gera um threshold de latência média e de taxa de erro para cada endpoint
const thresholdsPorEndpoint = ENDPOINTS.reduce((thresholds, endpoint) => {
  thresholds[`http_req_duration{endpoint:${endpoint}}`] = [SLO_LATENCIA];
  thresholds[`http_req_failed{endpoint:${endpoint}}`] = [SLO_ERROS];
  return thresholds;
}, {});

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
    // SLO geral
    http_req_duration: [SLO_LATENCIA, 'p(95)<1000'],
    http_req_failed: [SLO_ERROS],

    // SLO por modelo de carga
    'http_req_duration{modelo:fechado}': [SLO_LATENCIA],
    'http_req_duration{modelo:aberto}': [SLO_LATENCIA],
    'http_req_failed{modelo:fechado}': [SLO_ERROS],
    'http_req_failed{modelo:aberto}': [SLO_ERROS],

    // SLO por endpoint (latência média e taxa de erro)
    ...thresholdsPorEndpoint,

    // Checks
    checks: ['rate>0.95'],

    // Métricas customizadas
    duracao_jornada_compra: ['p(95)<20000'], // inclui o think time da jornada
    duracao_checkout: [SLO_LATENCIA],
    pedidos_criados_com_sucesso: ['rate>0.95'],
    usuarios_cadastrados: ['count>0'],
  },
};
