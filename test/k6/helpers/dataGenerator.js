import exec from 'k6/execution';
import { USER_PASSWORD } from '../config/env.js';

// Gera um identificador que não se repete entre VUs, iterações e execuções:
// timestamp + id global da iteração + sufixo aleatório.
function idUnico() {
  const iteracao = exec.scenario.iterationInTest;
  const aleatorio = Math.random().toString(36).substring(2, 8);
  return `${Date.now()}${iteracao}${aleatorio}`;
}

// Dados dinâmicos para o cadastro de usuário (e-mail não pode ser repetido).
export function gerarUsuario() {
  const id = idUnico();
  return {
    name: `Cliente Perf ${id}`,
    email: `cliente.${id}@perf.test`,
    password: USER_PASSWORD,
  };
}

// Dados dinâmicos para o cadastro de produto (nome único).
export function gerarProduto(categoryId) {
  const id = idUnico();
  return {
    name: `Produto Perf ${id}`,
    description: 'Produto criado pelo teste de performance',
    categoryId,
    price: Number((Math.random() * 1000 + 10).toFixed(2)),
    stock: 100,
  };
}
