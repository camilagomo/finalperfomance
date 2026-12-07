# Evidências: endpoints fora do SLO na API de eCommerce

Este documento mostra os endpoints da
[E-commerce Performance Lab API](https://github.com/tiagotaq/ecommerce_performance_lab_api) que ficaram
fora do SLO no teste de carga com k6. Para cada um estão a request realizada, as métricas medidas e as
respostas capturadas durante a carga.

## 1. SLO avaliado

Valores esperados para **todos os endpoints** da API:

| Indicador | Valor esperado | Threshold no k6 |
| --- | --- | --- |
| Latência/duração média das requests | até **400 ms** | `http_req_duration{endpoint:...}: avg<400` |
| Taxa de erros da aplicação | até **1%** | `http_req_failed{endpoint:...}: rate<0.01` |

Os thresholds foram criados **para cada endpoint**, em `test/k6/config/options.js`:

```js
const SLO_LATENCIA = 'avg<400';
const SLO_ERROS = 'rate<0.01';

// Gera um threshold de latência média e de taxa de erro para cada endpoint
const thresholdsPorEndpoint = ENDPOINTS.reduce((thresholds, endpoint) => {
  thresholds[`http_req_duration{endpoint:${endpoint}}`] = [SLO_LATENCIA];
  thresholds[`http_req_failed{endpoint:${endpoint}}`] = [SLO_ERROS];
  return thresholds;
}, {});
```

Cada request recebe a tag `endpoint` (`test/k6/helpers/http.js`), o que permite medir cada endpoint
separadamente:

```js
export function params(endpoint, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return { headers, tags: { endpoint } };
}
```

## 2. Como o teste foi executado

- **Data:** 07/12/2026, das 11:57:47 às 12:03:08 (UTC)
- **Ambiente:** API rodando localmente (`npm start`, `http://localhost:3000`), iniciada do zero antes do teste
- **Comando:** `K6_WEB_DASHBOARD=true K6_WEB_DASHBOARD_EXPORT=test/k6/reports/web-dashboard.html k6 run test/k6/tests/ecommerce.test.js`
- **Carga:**
    - de 0 a 2 min 30 s: **modelo fechado**, com até 50 usuários virtuais (`ramping-vus`);
    - de 2 min 40 s a 5 min 10 s: **modelo aberto**, com até 15 jornadas iniciadas por segundo (`ramping-arrival-rate`).
- **Jornada de cada usuário:** cadastro → login → `GET /products` → `GET /search/products` →
  `POST /products` (admin) → `POST /cart/items` → `POST /orders` → `GET /orders`
- **Volume:** 14.322 requisições, 1.791 usuários cadastrados e 1.778 jornadas completas
- **Web dashboard desta execução:** [`test/k6/reports/web-dashboard.html`](test/k6/reports/web-dashboard.html)

> **As requests enviadas são válidas.** Todo usuário é cadastrado e autenticado antes, o token é enviado
> no header `Authorization` e o carrinho recebe um produto com estoque antes do pedido. Os endpoints
> que **não** têm problema (`/auth/register`, `/auth/login`, `POST /products`, `/cart/items`) tiveram
> **0% de erro** com as mesmas requests. Os erros encontrados são **da aplicação** (HTTP 503), não do teste.

## 3. Resultado geral por endpoint

![Latência média e taxa de erros por endpoint](docs/img/resumo-por-endpoint.png)

| Endpoint | Requisições | Latência média | p95 | Máximo | Erros | SLO |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| `POST /auth/register` | 1.791 | 32,3 ms | 66 ms | 182 ms | 0,00% | ✅ |
| `POST /auth/login` | 1.792 | 29,8 ms | 60 ms | 133 ms | 0,00% | ✅ |
| **`GET /products`** | 1.791 | **1.060 ms** | 2.520 ms | 2.590 ms | 0,00% | ❌ latência |
| **`GET /search/products`** | 1.791 | **1.340 ms** | 2.040 ms | 2.110 ms | 0,00% | ❌ latência |
| `POST /products` | 1.791 | 7,9 ms | 29 ms | 89 ms | 0,00% | ✅ |
| `POST /cart/items` | 1.791 | 8,0 ms | 31 ms | 94 ms | 0,00% | ✅ |
| **`POST /orders`** | 1.789 | 63,8 ms | 94 ms | 165 ms | **89,43%** | ❌ erros |
| **`GET /orders`** | 1.784 | 62,4 ms | 89 ms | 178 ms | **38,06%** | ❌ erros |

Saída do k6 ao final da execução, com as métricas de cada endpoint:

![Saída do k6: métricas HTTP por endpoint](docs/img/terminal-http.png)

Thresholds avaliados pelo k6. Os marcados com ✗ foram violados:

![Saída do k6: thresholds](docs/img/terminal-thresholds.png)

## 4. Endpoints com problema

### 4.1 `GET /products`: latência média de 1.060 ms (SLO: 400 ms)

**Request realizada** (`test/k6/requests/productRequests.js`):

```js
export function listarProdutos(massa) {
  const url = `${BASE_URL}/products?category=${massa.categoria}&minPrice=${massa.precoMin}&maxPrice=${massa.precoMax}&page=1&limit=10`;
  const res = http.get(url, params('listar_produtos'));
  check(res, {
    'listar produtos: status 200': (r) => r.status === 200,
    'listar produtos: retorna itens': (r) => r.status === 200 && Array.isArray(r.json('items')),
  });
  return res;
}
```

Exemplo de request enviada: `GET /products?category=Computers&minPrice=100&maxPrice=5000&page=1&limit=10`

**Métricas:**

- latência média de **1.060 ms**, **2,65 vezes** o SLO;
- p95 de 2.520 ms e máximo de 2.590 ms;
- threshold `http_req_duration{endpoint:listar_produtos}: avg<400` **violado**.

**Comportamento:** a lentidão **cresce aos poucos** com a carga. Com até cerca de 30 req/s (modelo fechado),
a média fica entre 50 e 190 ms. A partir de cerca de 60 req/s, sobe para 400 a 800 ms. No pico do modelo
aberto (cerca de 100 req/s), passa de **2 s**. Todas as respostas foram HTTP 200, mas lentas.

**Request capturada com `curl` durante o pico de carga (12:01:37 UTC):**

```text
GET /products?category=Computers&minPrice=100&maxPrice=5000&page=1&limit=10
HTTP 200
[tempo total: 2.508631s]
```

### 4.2 `GET /search/products`: latência média de 1.340 ms (SLO: 400 ms)

**Request realizada** (`test/k6/requests/productRequests.js`):

```js
export function buscarProdutos(massa) {
  const res = http.get(`${BASE_URL}/search/products?q=${massa.termoBusca}&page=1&limit=10`, params('buscar_produtos'));
  check(res, {
    'buscar produtos: status 200': (r) => r.status === 200,
    'buscar produtos: retorna itens': (r) => r.status === 200 && Array.isArray(r.json('items')),
  });
  return res;
}
```

Exemplo de request enviada: `GET /search/products?q=notebook&page=1&limit=10`

**Métricas:**

- latência média de **1.340 ms**, **3,35 vezes** o SLO;
- mediana de 2.000 ms, p95 de 2.040 ms e máximo de 2.110 ms;
- threshold `http_req_duration{endpoint:buscar_produtos}: avg<400` **violado**.

**Comportamento:** a lentidão é **repentina**. Durante todo o modelo fechado (até cerca de 30 req/s), o
endpoint responde em cerca de 50 ms. Quando a carga do modelo aberto passa de cerca de 60 req/s, a latência
**salta** para cerca de 2 s e fica nesse patamar até a carga cair.

**Request capturada com `curl` durante o pico de carga (12:01:39 UTC):**

```text
GET /search/products?q=notebook&page=1&limit=10
HTTP 200
[tempo total: 2.020169s]
```

### 4.3 `POST /orders`: 89,43% de erros (SLO: 1%)

**Request realizada** (`test/k6/requests/orderRequests.js`). Antes dela, o usuário autenticado adiciona
um produto com estoque ao carrinho (`POST /cart/items`, que teve 0% de erro):

```js
export function criarPedido(token) {
  const res = http.post(`${BASE_URL}/orders`, null, params('criar_pedido', token));
  const ok = check(res, {
    'criar pedido: status 201': (r) => r.status === 201,
    'criar pedido: status PENDING': (r) => r.status === 201 && r.json('status') === 'PENDING',
  });
  duracaoCheckout.add(res.timings.duration);
  pedidosCriadosComSucesso.add(ok);
  return res;
}
```

**Métricas:**

- **1.600 de 1.789** requisições retornaram **HTTP 503**, uma taxa de erro de **89,43%** (89 vezes o SLO);
- a métrica customizada `pedidos_criados_com_sucesso` ficou em **10,56%**: só 189 pedidos foram criados;
- thresholds `http_req_failed{endpoint:criar_pedido}: rate<0.01` e `pedidos_criados_com_sucesso: rate>0.95` **violados**;
- a latência (média de 64 ms) está dentro do SLO: o problema aqui é de **erro**, não de lentidão.

**Comportamento:** os erros aparecem **logo no início do teste, com carga baixa** (cerca de 15 req/s), e
passam de 80% durante quase toda a execução, nos dois modelos de carga.

**Request capturada com `curl` durante a carga (12:01:37 UTC):**

```text
POST /orders
Authorization: Bearer <token do usuário>

HTTP/1.1 503 Service Unavailable
Content-Type: application/json; charset=utf-8

{"error":"Falha temporária ao processar a solicitação"}
[tempo total: 0.052966s]
```

As 3 tentativas de pedido feitas com `curl` (12:01:37, 12:01:42 e 12:01:46) retornaram HTTP 503.

### 4.4 `GET /orders`: 38,06% de erros (SLO: 1%)

**Request realizada** (`test/k6/requests/orderRequests.js`):

```js
export function listarPedidos(token) {
  const res = http.get(`${BASE_URL}/orders`, params('listar_pedidos', token));
  check(res, {
    'listar pedidos: status 200': (r) => r.status === 200,
    'listar pedidos: retorna lista': (r) => r.status === 200 && Array.isArray(r.json('items')),
  });
  return res;
}
```

**Métricas:**

- **679 de 1.784** requisições retornaram **HTTP 503**, uma taxa de erro de **38,06%** (38 vezes o SLO);
- threshold `http_req_failed{endpoint:listar_pedidos}: rate<0.01` **violado**;
- a latência (média de 62 ms) está dentro do SLO.

**Comportamento:** a taxa de erro **cresce com a carga**. Com pouca carga não há erros. A partir de cerca
de 30 req/s, aparecem entre 10% e 20% de erros. No pico do modelo aberto (cerca de 100 req/s), passa de **70%**.

**Request capturada com `curl` durante a carga (12:01:37 UTC):**

```text
GET /orders
Authorization: Bearer <token do usuário>

HTTP/1.1 503 Service Unavailable
Content-Type: application/json; charset=utf-8

{"error":"Falha temporária ao processar a solicitação"}
[tempo total: 0.084063s]
```

## 5. Relação entre a carga e os problemas

Os gráficos abaixo foram gerados a partir das métricas de cada requisição do teste (saída CSV do k6),
agrupadas a cada 10 segundos. A área cinza é o total de requisições por segundo recebidas pela API.

**Latência média por endpoint:** `GET /products` e `GET /search/products` passam muito da linha do SLO
(400 ms) quando a carga aumenta. Os outros endpoints ficam abaixo de 100 ms o tempo todo.

![Latência média por endpoint ao longo do teste](docs/img/latencia-por-endpoint.png)

**Taxa de erro por endpoint:** `POST /orders` falha mesmo com carga baixa. `GET /orders` falha cada vez
mais conforme a carga sobe. Os demais endpoints ficam em 0%.

![Taxa de erro por endpoint ao longo do teste](docs/img/erros-por-endpoint.png)

**Modelo fechado x modelo aberto:**

| Modelo | Latência média | Taxa de erros |
| --- | ---: | ---: |
| Fechado (até 50 VUs) | 43,9 ms | 11,51% |
| Aberto (até 15 iterações/s) | **415,7 ms** | **17,31%** |

No modelo fechado, cada VU só começa uma nova jornada quando termina a anterior, então a carga fica
limitada a cerca de 30 req/s e a lentidão quase não aparece. No modelo aberto, a taxa de chegada continua
a mesma mesmo com a API lenta, a carga chega a cerca de 100 req/s e os problemas aparecem com clareza.

## 6. Web dashboard da execução

Arquivo completo: [`test/k6/reports/web-dashboard.html`](test/k6/reports/web-dashboard.html). Baixe e abra no navegador.

Visão geral: taxa de requisições, p95 da duração e taxa de falhas ao longo do teste.

![Web dashboard: visão geral](docs/img/dashboard-overview.png)

Resumo das métricas, incluindo as métricas customizadas:

![Web dashboard: resumo](docs/img/dashboard-summary.png)

## 7. Conclusão

O teste encontrou **4 endpoints fora do SLO**:

| # | Endpoint | Problema | Medido | SLO |
| --- | --- | --- | ---: | ---: |
| 1 | `GET /products` | Lentidão que cresce com a carga | média de 1.060 ms | 400 ms |
| 2 | `GET /search/products` | Lentidão repentina acima de cerca de 60 req/s | média de 1.340 ms | 400 ms |
| 3 | `POST /orders` | Erros HTTP 503 mesmo com carga baixa | 89,43% de erros | 1% |
| 4 | `GET /orders` | Erros HTTP 503 que crescem com a carga | 38,06% de erros | 1% |

## 8. Como reproduzir

1. Suba a API de eCommerce (`npm install` e `npm start`).
2. Na raiz deste repositório, rode
   `K6_WEB_DASHBOARD=true K6_WEB_DASHBOARD_EXPORT=relatorio.html k6 run test/k6/tests/ecommerce.test.js`.
3. Confira, no resumo do k6, as linhas `{ endpoint:... }` de `http_req_duration` e `http_req_failed`
   e os thresholds marcados com ✗.

Os valores exatos variam um pouco a cada execução, mas os mesmos 4 endpoints ficam fora do SLO em todas.
