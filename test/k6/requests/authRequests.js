import http from 'k6/http';
import { check } from 'k6';
import { BASE_URL } from '../config/env.js';
import { params } from '../helpers/http.js';
import { usuariosCadastrados } from '../helpers/metrics.js';

export function cadastrarUsuario(usuario) {
  const res = http.post(`${BASE_URL}/auth/register`, JSON.stringify(usuario), params('cadastro'));
  const ok = check(res, {
    'cadastro: status 201': (r) => r.status === 201,
    'cadastro: retorna o e-mail cadastrado': (r) => r.status === 201 && r.json('user.email') === usuario.email,
  });
  if (ok) usuariosCadastrados.add(1);
  return res;
}

// Faz login e devolve o token JWT para ser reaproveitado nas próximas requisições.
export function login(email, password) {
  const res = http.post(`${BASE_URL}/auth/login`, JSON.stringify({ email, password }), params('login'));
  check(res, {
    'login: status 200': (r) => r.status === 200,
    'login: retorna token': (r) => r.status === 200 && typeof r.json('token') === 'string',
  });
  return res.status === 200 && res.body ? res.json('token') : null;
}
