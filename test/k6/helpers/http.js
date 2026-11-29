// Monta os parâmetros das requisições: cabeçalhos, token e tag do endpoint.
export function params(endpoint, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return { headers, tags: { endpoint } };
}
