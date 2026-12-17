// Arruma o Notion uma vez: ajusta a tabela Hábito e cria Faturamento e Livros.
// Pode rodar de novo sem estragar nada: só faz o que ainda falta.
import { api, token, acharBanco, acharPagina } from './notion-lib.mjs';

if (!token) { console.error('Falta o segredo NOTION_TOKEN'); process.exit(1); }

const habito = await acharBanco('Hábito');
if (!habito) { console.error('Não achei a tabela "Hábito". Ela foi liberada para a integração?'); process.exit(1); }
console.log('Hábito encontrada. Colunas atuais:', Object.entries(habito.properties).map(([n, p]) => n + ' (' + p.type + ')').join(', '));

const props = habito.properties;
const por = nome => Object.entries(props).find(([n]) => n.trim().toLowerCase() === nome.toLowerCase());
const mud = {};
const renomear = (de, para) => { const e = por(de); if (e && !por(para)) mud[e[1].id] = { name: para }; };
const apagar = de => { const e = por(de); if (e) mud[e[1].id] = null; };
const criar = (nome, def) => { if (!por(nome)) mud[nome] = def; };

renomear('Name', 'Dia');
renomear('Date', 'Data');
renomear('Workout', 'Treino');
renomear('2L of water', 'Água 2L');
renomear('Inglish', 'Inglês');
renomear('No sugar', 'Sem açúcar');
apagar('Work');
apagar('Notes and Visualization');
apagar('Read pages');
criar('Sono (h)', { number: { format: 'number' } });
criar('Leitura (min)', { number: { format: 'number' } });
criar('Posts', { number: { format: 'number' } });

if (Object.keys(mud).length) {
  await api('PATCH', '/databases/' + habito.id, { properties: mud });
  console.log('Colunas ajustadas:', Object.keys(mud).length);
}
// Barra de progresso passa a contar só as 4 caixinhas que ficaram
const barra = por('Barra de progresso');
if (barra) {
  await api('PATCH', '/databases/' + habito.id, { properties: { [barra[1].id]: { formula: { expression:
    '(if(prop("Água 2L"), 1, 0) + if(prop("Inglês"), 1, 0) + if(prop("Sem açúcar"), 1, 0) + if(prop("Treino"), 1, 0)) / 4' } } } });
  console.log('Barra de progresso refeita.');
}

const painel = await acharPagina('Painel de Controle');
if (!painel) { console.error('Não achei a página "Painel de Controle" para criar as tabelas novas.'); process.exit(1); }

async function criarBanco(nome, properties) {
  if (await acharBanco(nome)) { console.log('"' + nome + '" já existe.'); return; }
  await api('POST', '/databases', {
    parent: { type: 'page_id', page_id: painel.id },
    is_inline: true,
    title: [{ type: 'text', text: { content: nome } }],
    properties
  });
  console.log('"' + nome + '" criada.');
}

await criarBanco('Faturamento', {
  'Descrição': { title: {} },
  'Data': { date: {} },
  'Valor': { number: { format: 'real' } },
  'Projeto': { select: { options: [{ name: 'Selari', color: 'yellow' }, { name: 'Focuz', color: 'orange' }] } }
});
await criarBanco('Livros', {
  'Título': { title: {} },
  'Autor': { rich_text: {} },
  'Status': { select: { options: [{ name: 'Lendo', color: 'blue' }, { name: 'Terminado', color: 'green' }, { name: 'Quero ler', color: 'gray' }] } },
  'Terminei em': { date: {} }
});
console.log('Pronto.');
