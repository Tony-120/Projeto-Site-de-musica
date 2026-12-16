const local = process.env.NODE_ENV !== 'production';
export const STUDENT_API = process.env.REACT_APP_STUDENT_API || (local ? 'http://localhost:5000' : '/api/alunos');
export const SCHOOL_API = process.env.REACT_APP_SCHOOL_API || (local ? 'http://localhost:8000' : '/api/escolas');
export const QUERY_API = process.env.REACT_APP_QUERY_API || (local ? 'http://localhost:4000' : '/api/consulta');

export async function request(url, options = {}) {
  const { body, ...rest } = options;
  const response = await fetch(url, {
    credentials: 'omit', ...rest,
    ...(body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Não foi possível concluir a operação.');
  return result;
}
