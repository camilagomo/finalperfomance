import http from 'k6/http';
import { check } from 'k6';
import { BASE_URL } from '../config/env.js';
import { params } from '../helpers/http.js';

export function criarCategoria(token, nome) {
  const res = http.post(`${BASE_URL}/categories`, JSON.stringify({ name: nome }), params('criar_categoria', token));
  check(res, { 'criar categoria: status 201': (r) => r.status === 201 });
  return res;
}

export function criarProduto(token, produto) {
  const res = http.post(`${BASE_URL}/products`, JSON.stringify(produto), params('criar_produto', token));
  check(res, {
    'criar produto: status 201': (r) => r.status === 201,
    'criar produto: nome correto': (r) => r.status === 201 && r.json('name') === produto.name,
  });
  return res;
}

export function listarProdutos(massa) {
  const url = `${BASE_URL}/products?category=${massa.categoria}&minPrice=${massa.precoMin}&maxPrice=${massa.precoMax}&page=1&limit=10`;
  const res = http.get(url, params('listar_produtos'));
  check(res, {
    'listar produtos: status 200': (r) => r.status === 200,
    'listar produtos: retorna itens': (r) => r.status === 200 && Array.isArray(r.json('items')),
  });
  return res;
}

export function buscarProdutos(massa) {
  const res = http.get(`${BASE_URL}/search/products?q=${massa.termoBusca}&page=1&limit=10`, params('buscar_produtos'));
  check(res, {
    'buscar produtos: status 200': (r) => r.status === 200,
    'buscar produtos: retorna itens': (r) => r.status === 200 && Array.isArray(r.json('items')),
  });
  return res;
}
