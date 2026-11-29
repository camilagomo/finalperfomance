# Testes de Performance com K6 – API de eCommerce

Projeto de testes de performance com **[K6](https://k6.io/)** para a
[E-commerce Performance Lab API](https://github.com/tiagotaq/ecommerce_performance_lab_api).

O teste simula a jornada de compra de um cliente: cadastro → login → listagem e busca de produtos →
cadastro de produto (admin) → carrinho → pedido → consulta de pedidos. A carga é aplicada com
**modelo fechado** e com **modelo aberto**.

**SLO (valor esperado):** latência de até **400 ms** (p95).

---

## Estrutura do projeto

```text
test/
  k6/
    config/
      env.js              # variáveis de ambiente (URL, credenciais, think time, carga)
      options.js          # cenários (modelo fechado e aberto), stages e thresholds
    data/
      massa-produtos.json # massa de dados externa (Data Driven Test)
    helpers/
      dataGenerator.js    # geração dinâmica de dados únicos (usuário e produto)
      http.js             # cabeçalhos, token Bearer e tag do endpoint
      metrics.js          # métricas customizadas
      thinkTime.js        # think time (sleep)
    requests/
      authRequests.js     # POST /auth/register, POST /auth/login
      productRequests.js  # POST /categories, POST /products, GET /products, GET /search/products
      cartRequests.js     # POST /cart/items
      orderRequests.js    # POST /orders, GET /orders
    tests/
      ecommerce.test.js   # script principal: SharedArray, setup() e a jornada de compra
```

---

## Como executar

### 1. Subir a API

Requer Node.js 18+.

```bash
git clone https://github.com/tiagotaq/ecommerce_performance_lab_api.git
cd ecommerce_performance_lab_api
npm install
npm start          # http://localhost:3000
```

### 2. Rodar o teste

Requer o [K6 instalado](https://grafana.com/docs/k6/latest/set-up/install-k6/). Na raiz deste repositório:

```bash
k6 run test/k6/tests/ecommerce.test.js
```

Duração total: cerca de **5 min 20 s** (2 min 30 s de modelo fechado + 2 min 30 s de modelo aberto).

Para gerar um relatório HTML:

```bash
K6_WEB_DASHBOARD=true K6_WEB_DASHBOARD_EXPORT=relatorio.html k6 run test/k6/tests/ecommerce.test.js
```

No Windows (PowerShell):

```powershell
$env:K6_WEB_DASHBOARD="true"; $env:K6_WEB_DASHBOARD_EXPORT="relatorio.html"; k6 run test/k6/tests/ecommerce.test.js
```

### 3. Variáveis de ambiente (opcionais)

| Variável | Padrão | Descrição |
| --- | --- | --- |
| `BASE_URL` | `http://localhost:3000` | URL da API |
| `ADMIN_EMAIL` | `admin@ecommerce.local` | E-mail do administrador usado no `setup()` |
| `ADMIN_PASSWORD` | `123456` | Senha do administrador |
| `USER_PASSWORD` | `Senha@123` | Senha dos usuários criados no teste |
| `THINK_TIME_MIN` | `1` | Think time mínimo (segundos) |
| `THINK_TIME_MAX` | `2` | Think time máximo (segundos) |
| `MAX_VUS` | `50` | Pico de usuários virtuais no modelo fechado |
| `MAX_RATE` | `15` | Pico de iterações por segundo no modelo aberto |

Exemplo:

```bash
k6 run -e BASE_URL=http://localhost:3000 -e MAX_VUS=20 -e MAX_RATE=5 test/k6/tests/ecommerce.test.js
```

---

## Onde cada conceito foi aplicado

### Rampup e Rampdown (stages)
**Arquivo:** `test/k6/config/options.js`

Os dois cenários usam `stages`. A carga sobe em duas etapas (ramp-up), fica constante por 1 minuto
e depois desce até zero (ramp-down):

```js
stages: [
  { duration: '30s', target: Math.ceil(MAX_VUS / 3) }, // ramp-up
  { duration: '30s', target: MAX_VUS },                 // ramp-up
  { duration: '1m', target: MAX_VUS },                  // carga constante
  { duration: '30s', target: 0 },                       // ramp-down
],
```

No modelo fechado, o `target` é a quantidade de VUs. No modelo aberto, é a quantidade de iterações por segundo.

### Think Time (sleep)
**Arquivo:** `test/k6/helpers/thinkTime.js` (usado em `test/k6/tests/ecommerce.test.js`)

A função `pensar()` chama `sleep()` com um tempo aleatório entre `THINK_TIME_MIN` e `THINK_TIME_MAX`,
simulando a pausa de um usuário real. Ela é chamada entre cada ação da jornada de compra.

### Checks
**Arquivos:** `test/k6/requests/*.js` e `setup()` em `test/k6/tests/ecommerce.test.js`

Toda requisição valida o status HTTP e o conteúdo da resposta. Exemplos:
- `cadastro: status 201` e `cadastro: retorna o e-mail cadastrado` (`authRequests.js`)
- `login: retorna token` (`authRequests.js`)
- `carrinho: contém o produto` (`cartRequests.js`)
- `criar pedido: status PENDING` (`orderRequests.js`)

### Thresholds
**Arquivo:** `test/k6/config/options.js`

- `http_req_duration: p(95)<400`: o SLO de 400 ms, no geral, **por endpoint** (tag `endpoint`) e **por modelo de carga** (tag `modelo`)
- `http_req_failed: rate<0.01`: menos de 1% de erros, no geral, por endpoint e por modelo
- `checks: rate>0.95`: pelo menos 95% dos checks devem passar
- Thresholds sobre as métricas customizadas (`duracao_checkout`, `pedidos_criados_com_sucesso`, `duracao_jornada_compra`, `usuarios_cadastrados`)

### Geração dinâmica de dados únicos
**Arquivo:** `test/k6/helpers/dataGenerator.js`

- `gerarUsuario()` cria nome e **e-mail únicos** para o `POST /auth/register`, que retorna 409 se o e-mail já existir.
- `gerarProduto()` cria um **nome de produto único** para o `POST /products`.

A unicidade vem da combinação de `Date.now()`, do número global da iteração
(`exec.scenario.iterationInTest`, que não se repete entre VUs) e de um sufixo aleatório.

### Reaproveitamento de dados de outra request
**Arquivo:** `test/k6/tests/ecommerce.test.js` (e `login()` em `test/k6/requests/authRequests.js`)

- O **token JWT** retornado pelo `POST /auth/login` é guardado e enviado no header
  `Authorization: Bearer` do `POST /cart/items`, `POST /orders` e `GET /orders`.
- O **id do produto** retornado pelo `POST /products` é usado no `POST /cart/items`.
- O **token do admin** e o **id da categoria** gerados no `setup()` são usados em todas as iterações para cadastrar produtos.

### Variáveis de ambiente
**Arquivo:** `test/k6/config/env.js`

Todas as configurações são lidas de `__ENV`, com valor padrão. Por exemplo,
`__ENV.BASE_URL || 'http://localhost:3000'`. Veja a tabela em [Variáveis de ambiente](#3-variáveis-de-ambiente-opcionais).

### Leitura de massa de dados com Shared Array (Data Driven Test)
**Arquivos:** `test/k6/data/massa-produtos.json` e `test/k6/tests/ecommerce.test.js`

```js
const massaProdutos = new SharedArray('massa de produtos', function () {
  return JSON.parse(open('../data/massa-produtos.json'));
});
```

O arquivo é lido **uma única vez** e compartilhado entre todos os VUs, em memória somente leitura.
Cada iteração sorteia uma linha da massa, que define a **categoria** e a **faixa de preço** do
`GET /products`, o **termo de busca** do `GET /search/products` e a **quantidade** do `POST /cart/items`.

### Uso da função setup
**Arquivo:** `test/k6/tests/ecommerce.test.js`

O `setup()` roda uma vez antes da carga:
1. Verifica se a API está no ar (`GET /status`). Se não estiver, aborta o teste com `fail()`.
2. Faz login como administrador.
3. Cria uma categoria exclusiva para o teste (`POST /categories`).

Ele retorna `{ adminToken, categoryId }`, que chega como parâmetro (`dados`) em todas as iterações.

### Métricas customizadas
**Arquivo:** `test/k6/helpers/metrics.js` (alimentadas em `ecommerce.test.js`, `authRequests.js` e `orderRequests.js`)

| Métrica | Tipo | O que mede |
| --- | --- | --- |
| `duracao_jornada_compra` | Trend | Tempo total da jornada de compra, incluindo think time |
| `duracao_checkout` | Trend | Tempo de resposta do `POST /orders` |
| `pedidos_criados_com_sucesso` | Rate | Percentual de pedidos criados com sucesso |
| `usuarios_cadastrados` | Counter | Total de usuários cadastrados no teste |

### Carga com modelo fechado (quantidade de usuários virtuais)
**Arquivo:** `test/k6/config/options.js`, cenário `modelo_fechado`

Executor `ramping-vus`: a carga é definida pela **quantidade de VUs** (até 50). Cada VU só começa
uma nova jornada quando termina a anterior, então o throughput cai se a API ficar lenta.

### Carga com modelo aberto (throughput)
**Arquivo:** `test/k6/config/options.js`, cenário `modelo_aberto`

Executor `ramping-arrival-rate`: a carga é definida pela **taxa de chegada** (até 15 jornadas
iniciadas por segundo), **independentemente** de as anteriores terem terminado. O k6 aloca VUs
conforme a necessidade (`preAllocatedVUs: 100`, `maxVUs: 400`). Esse cenário começa em `startTime: '2m40s'`, depois do modelo fechado.

### Modularização de testes
**Pasta:** `test/k6/`

O código foi separado por responsabilidade: configuração (`config/`), massa de dados (`data/`),
utilitários (`helpers/`), uma função por endpoint (`requests/`) e o script principal (`tests/`), que só
monta a jornada importando os módulos. Assim, novos testes podem reaproveitar as mesmas requisições.

---

## Resultados e análise (bônus)

Resultado de uma execução local com as configurações padrão (cerca de 14 mil requisições):

| Endpoint | p95 | Taxa de erro | SLO 400 ms |
| --- | --- | --- | --- |
| `POST /auth/login` | 51 ms | 0% | ✅ |
| `GET /products` | **2,52 s** | 0% | ❌ |
| `GET /search/products` | **2,03 s** | 0% | ❌ |
| `POST /cart/items` | 26 ms | 0% | ✅ |
| `POST /orders` | 86 ms | **87,9%** (HTTP 503) | ❌ erros |
| `GET /orders` | 86 ms | **37,5%** (HTTP 503) | ❌ erros |

| Modelo | p95 geral | Taxa de erro |
| --- | --- | --- |
| Fechado (até 50 VUs) | 201 ms | 11,4% |
| Aberto (até 15 iterações/s) | **2,04 s** | 17,0% |

### Endpoints com lentidão e erros acima do esperado

1. **`GET /products`: lentidão que cresce aos poucos.** A latência aumenta conforme sobe o número de
   requisições por segundo na API e chega a cerca de 2,5 s no pico do modelo aberto. Viola o SLO de 400 ms.
2. **`GET /search/products`: lentidão repentina.** Com pouca carga responde rápido, mas a partir de um
   certo volume de requisições a latência salta para cerca de 2 s. Viola o SLO de 400 ms.
3. **`POST /orders`: erros repentinos.** Começa a responder **HTTP 503** ("Falha temporária ao processar
   a solicitação") mesmo com carga baixa, e a maioria dos pedidos falha. Por isso a métrica
   `pedidos_criados_com_sucesso` ficou em cerca de 12%.
4. **`GET /orders`: erros que crescem aos poucos.** A taxa de **HTTP 503** aumenta junto com a carga e
   passa de 35% no total.

Os demais endpoints (`/auth/register`, `/auth/login`, `/products` POST, `/cart/items`) ficaram bem
abaixo de 400 ms e sem erros. No modelo fechado a carga é limitada pelos VUs, então a lentidão aparece
menos (p95 de 201 ms). No modelo aberto a taxa de chegada não diminui quando a API fica lenta, e os
problemas aparecem com clareza (p95 de 2 s).

> Os thresholds que falham na execução são esperados: eles mostram que esses 4 endpoints não atendem
> ao SLO definido. Por isso o k6 termina com código de saída 99.
