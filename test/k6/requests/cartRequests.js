import http from 'k6/http';
import { check } from 'k6';
import { BASE_URL } from '../config/env.js';
import { params } from '../helpers/http.js';

export function adicionarItemAoCarrinho(token, productId, quantity) {
  const res = http.post(
    `${BASE_URL}/cart/items`,
    JSON.stringify({ productId, quantity }),
    params('adicionar_carrinho', token),
  );
  check(res, {
    'carrinho: status 201': (r) => r.status === 201,
    'carrinho: contém o produto': (r) => r.status === 201 && (r.json('items') || []).some((i) => i.productId === productId),
  });
  return res;
}
