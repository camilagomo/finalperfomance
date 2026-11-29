import { check, group, fail } from 'k6';
import http from 'k6/http';
import { SharedArray } from 'k6/data';

import { options as opcoes } from '../config/options.js';
import { BASE_URL, ADMIN_EMAIL, ADMIN_PASSWORD } from '../config/env.js';
import { gerarUsuario, gerarProduto } from '../helpers/dataGenerator.js';
import { duracaoJornadaCompra } from '../helpers/metrics.js';
import { pensar } from '../helpers/thinkTime.js';
import { cadastrarUsuario, login } from '../requests/authRequests.js';
import { criarCategoria, criarProduto, listarProdutos, buscarProdutos } from '../requests/productRequests.js';
import { adicionarItemAoCarrinho } from '../requests/cartRequests.js';
import { criarPedido, listarPedidos } from '../requests/orderRequests.js';

export const options = opcoes;

// Data Driven Test: massa de dados lida de arquivo externo uma única vez e
// compartilhada (somente leitura) entre todos os VUs.
const massaProdutos = new SharedArray('massa de produtos', function () {
  return JSON.parse(open('../data/massa-produtos.json'));
});

// setup(): executa uma única vez antes da carga.
// Verifica se a API está no ar, faz login como admin e cria uma categoria para o teste.
export function setup() {
  const status = http.get(`${BASE_URL}/status`);
  if (!check(status, { 'setup: API disponível': (r) => r.status === 200 })) {
    fail(`API indisponível em ${BASE_URL}`);
  }

  const adminToken = login(ADMIN_EMAIL, ADMIN_PASSWORD);
  if (!adminToken) fail('Não foi possível autenticar o administrador');

  const categoria = criarCategoria(adminToken, `Categoria Perf ${Date.now()}`);
  return { adminToken, categoryId: categoria.json('id') };
}

// Jornada de compra executada pelos dois cenários (modelo fechado e modelo aberto).
export function jornadaDeCompra(dados) {
  const inicio = Date.now();
  const massa = massaProdutos[Math.floor(Math.random() * massaProdutos.length)];
  let token;

  group('01 - Cadastro e login', () => {
    const usuario = gerarUsuario();
    cadastrarUsuario(usuario);
    pensar();
    // Token gerado no login é reaproveitado nas requisições seguintes.
    token = login(usuario.email, usuario.password);
  });
  if (!token) return;
  pensar();

  group('02 - Catálogo', () => {
    listarProdutos(massa);
    pensar();
    buscarProdutos(massa);
  });
  pensar();

  let productId;
  group('03 - Admin cadastra produto', () => {
    // Usa o token do admin e a categoria criados no setup().
    const produto = criarProduto(dados.adminToken, gerarProduto(dados.categoryId));
    productId = produto.status === 201 ? produto.json('id') : null;
  });
  if (!productId) return;
  pensar();

  group('04 - Carrinho e pedido', () => {
    // Reaproveita o id do produto retornado pela request anterior.
    adicionarItemAoCarrinho(token, productId, massa.quantidade);
    pensar();
    criarPedido(token);
    pensar();
    listarPedidos(token);
  });

  duracaoJornadaCompra.add(Date.now() - inicio);
  pensar();
}
