import http from 'k6/http';
import { check } from 'k6';
import { BASE_URL } from '../config/env.js';
import { params } from '../helpers/http.js';
import { duracaoCheckout, pedidosCriadosComSucesso } from '../helpers/metrics.js';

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

export function listarPedidos(token) {
  const res = http.get(`${BASE_URL}/orders`, params('listar_pedidos', token));
  check(res, {
    'listar pedidos: status 200': (r) => r.status === 200,
    'listar pedidos: retorna lista': (r) => r.status === 200 && Array.isArray(r.json('items')),
  });
  return res;
}
