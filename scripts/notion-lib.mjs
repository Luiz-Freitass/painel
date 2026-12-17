// Funções comuns para falar com a API do Notion.
// A chave fica no segredo NOTION_TOKEN do GitHub, nunca no código.
export const token = process.env.NOTION_TOKEN;

export async function api(metodo, caminho, corpo) {
  const r = await fetch('https://api.notion.com/v1' + caminho, {
    method: metodo,
    headers: {
      Authorization: 'Bearer ' + token,
      'Notion-Version': '2022-06-28',
      'Content-Type': 'application/json'
    },
    body: corpo ? JSON.stringify(corpo) : undefined
  });
  const j = await r.json();
  if (!r.ok) throw new Error(metodo + ' ' + caminho + ' -> ' + r.status + ' ' + (j.message || JSON.stringify(j)));
  return j;
}

const titulo = o => (o.title || []).map(t => t.plain_text).join('').trim();

// Acha um banco de dados (tabela) pelo nome, entre os liberados para a integração
export async function acharBanco(nome) {
  const r = await api('POST', '/search', { query: nome, filter: { property: 'object', value: 'database' } });
  return r.results.find(d => titulo(d).toLowerCase() === nome.toLowerCase()) || null;
}

export async function acharPagina(nome) {
  const r = await api('POST', '/search', { query: nome, filter: { property: 'object', value: 'page' } });
  return r.results.find(p => {
    const t = Object.values(p.properties || {}).find(x => x.type === 'title');
    return t && t.title.map(x => x.plain_text).join('').trim().toLowerCase() === nome.toLowerCase();
  }) || null;
}

export async function linhas(id) {
  const out = [];
  let cursor;
  do {
    const r = await api('POST', '/databases/' + id + '/query', cursor ? { start_cursor: cursor, page_size: 100 } : { page_size: 100 });
    out.push(...r.results);
    cursor = r.has_more ? r.next_cursor : null;
  } while (cursor);
  return out;
}

// Lê o valor simples de uma propriedade de linha
export function valor(p) {
  if (!p) return null;
  switch (p.type) {
    case 'number': return p.number;
    case 'checkbox': return p.checkbox;
    case 'date': return p.date ? p.date.start.slice(0, 10) : null;
    case 'select': return p.select ? p.select.name : null;
    case 'status': return p.status ? p.status.name : null;
    case 'title': return p.title.map(t => t.plain_text).join('').trim() || null;
    case 'rich_text': return p.rich_text.map(t => t.plain_text).join('').trim() || null;
    case 'formula': return p.formula[p.formula.type] ?? null;
    default: return null;
  }
}
