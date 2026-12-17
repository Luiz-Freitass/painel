// Lê as tabelas do Notion (Hábito, Faturamento, Livros) e grava em dados.json.
// Sem o segredo NOTION_TOKEN, não faz nada.
import { readFileSync, writeFileSync } from 'node:fs';
import { token, acharBanco, linhas, valor } from './notion-lib.mjs';

if (!token) { console.log('Sem NOTION_TOKEN: pulando o Notion.'); process.exit(0); }

const dados = JSON.parse(readFileSync('dados.json', 'utf8'));
const hoje = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const pega = (l, ...nomes) => { for (const n of nomes) { const k = Object.keys(l.properties).find(x => x.trim().toLowerCase() === n.toLowerCase()); if (k) return valor(l.properties[k]); } return null; };
const domingo = d => { const dt = new Date(d + 'T12:00:00Z'); dt.setUTCDate(dt.getUTCDate() - dt.getUTCDay()); return dt.toISOString().slice(0, 10); };

// 1) Hábito: um dia por linha -> soma por semana
const hab = await acharBanco('Hábito');
if (hab) {
  const dias = [];
  for (const l of await linhas(hab.id)) {
    const d = pega(l, 'Data', 'Date');
    if (!d) continue;
    dias.push({ d, sono: pega(l, 'Sono (h)'), treino: !!pega(l, 'Treino'), leitura: pega(l, 'Leitura (min)'), posts: pega(l, 'Posts'),
      agua: !!pega(l, 'Água 2L'), ingles: !!pega(l, 'Inglês'), acucar: !!pega(l, 'Sem açúcar') });
  }
  dias.sort((a, b) => a.d.localeCompare(b.d));
  // Últimos 60 dias para o cartão Hábitos
  const corte = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10);
  dados.dias = dias.filter(x => x.d >= corte && x.d <= hoje).map(x => [x.d, x.agua ? 1 : 0, x.ingles ? 1 : 0, x.acucar ? 1 : 0, x.treino ? 1 : 0]);

  const sem = {};
  for (const x of dias) (sem[domingo(x.d)] ||= []).push(x);
  const vazio = { commits: null, sono_h: null, treinos: null, posts: null, leitura_h: null };
  for (const [dom, xs] of Object.entries(sem)) {
    let s = dados.semanas.find(r => r.semana === dom);
    if (!s) { s = { semana: dom, ...vazio }; dados.semanas.push(s); }
    const sonos = xs.map(x => x.sono).filter(v => typeof v === 'number');
    s.sono_h = sonos.length ? Math.round(sonos.reduce((a, b) => a + b, 0) / sonos.length * 10) / 10 : null;
    s.treinos = xs.filter(x => x.treino).length;
    const min = xs.map(x => x.leitura).filter(v => typeof v === 'number');
    s.leitura_h = min.length ? Math.round(min.reduce((a, b) => a + b, 0) / 60 * 10) / 10 : null;
    const ps = xs.map(x => x.posts).filter(v => typeof v === 'number');
    s.posts = ps.length ? ps.reduce((a, b) => a + b, 0) : null;
  }
  dados.semanas.sort((a, b) => a.semana.localeCompare(b.semana));
  console.log('Hábito:', dias.length, 'dias');
}

// 2) Faturamento: um pagamento por linha -> soma por mês e por projeto
const fat = await acharBanco('Faturamento');
if (fat) {
  const pags = (await linhas(fat.id)).map(l => ({ d: pega(l, 'Data'), v: pega(l, 'Valor'), p: pega(l, 'Projeto') })).filter(x => x.d && typeof x.v === 'number');
  // Tabela vazia = ainda sem dado (não é o mesmo que R$ 0)
  if (!pags.length) console.log('Faturamento: tabela vazia, mantendo sem dado');
  else {
  const porMes = {};
  for (const x of pags) porMes[x.d.slice(0, 7)] = (porMes[x.d.slice(0, 7)] || 0) + x.v;
  const mesAtual = hoje.slice(0, 7);
  if (!(mesAtual in porMes)) porMes[mesAtual] = 0;
  dados.meses = Object.keys(porMes).sort().map(m => ({ mes: m, faturamento: porMes[m] }));
  for (const pr of dados.projetos || []) {
    const meus = pags.filter(x => x.p === pr.nome);
    for (const n of pr.numeros || []) {
      if (n.rotulo === 'Faturamento do mês') n.valor = meus.filter(x => x.d.startsWith(mesAtual)).reduce((a, x) => a + x.v, 0);
      if (n.rotulo === 'Faturamento total') n.valor = meus.reduce((a, x) => a + x.v, 0);
    }
  }
  console.log('Faturamento:', pags.length, 'pagamentos');
  }
}

// 3) Livros: o que está "Lendo" e os terminados
const liv = await acharBanco('Livros');
if (liv) {
  const ls = (await linhas(liv.id)).map(l => ({ titulo: pega(l, 'Título'), autor: pega(l, 'Autor'), status: pega(l, 'Status'), fim: pega(l, 'Terminei em') })).filter(x => x.titulo);
  const lendo = ls.find(x => x.status === 'Lendo');
  dados.lendo = lendo ? { titulo: lendo.titulo, autor: lendo.autor } : null;
  dados.livros_terminados = ls.filter(x => x.status === 'Terminado').map(x => ({ titulo: x.titulo, data: x.fim })).sort((a, b) => String(a.data).localeCompare(String(b.data)));
  console.log('Livros:', ls.length);
}

dados.atualizado = hoje;
const fmtObj = o => JSON.stringify(o).replace(/,"/g, ', "').replace(/":/g, '": ');
const partes = Object.entries(dados).map(([k, v]) => '  ' + JSON.stringify(k) + ': ' +
  (Array.isArray(v) ? (v.length ? '[\n' + v.map(x => '    ' + fmtObj(x)).join(',\n') + '\n  ]' : '[]') : JSON.stringify(v)));
writeFileSync('dados.json', '{\n' + partes.join(',\n') + '\n}\n');
console.log('dados.json gravado.');
