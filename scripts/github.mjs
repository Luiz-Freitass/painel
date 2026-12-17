// Puxa o calendário de contribuições do GitHub e grava em github.json.
// Também acerta o número "commits" de cada semana em dados.json.
// Precisa da variável GH_TOKEN (no GitHub Actions ela vem pronta).
import { readFileSync, writeFileSync } from 'node:fs';

const USUARIO = 'Luiz-Freitass';
const token = process.env.GH_TOKEN;
if (!token) { console.error('Falta GH_TOKEN'); process.exit(1); }

const query = `{user(login:"${USUARIO}"){contributionsCollection{contributionCalendar{totalContributions weeks{contributionDays{date contributionCount}}}}}}`;
const r = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: { Authorization: 'bearer ' + token, 'Content-Type': 'application/json', 'User-Agent': 'painel' },
  body: JSON.stringify({ query })
});
const j = await r.json();
if (!j.data) { console.error(JSON.stringify(j)); process.exit(1); }
const cal = j.data.user.contributionsCollection.contributionCalendar;
const dias = cal.weeks.flatMap(w => w.contributionDays).map(d => [d.date, d.contributionCount]);
const hoje = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });

writeFileSync('github.json', JSON.stringify({ usuario: USUARIO, atualizado: hoje, total: cal.totalContributions, dias }) + '\n');

// Soma por semana (domingo) e acerta dados.json
const porSemana = {};
for (const [d, n] of dias) {
  const dt = new Date(d + 'T12:00:00Z');
  dt.setUTCDate(dt.getUTCDate() - dt.getUTCDay());
  const dom = dt.toISOString().slice(0, 10);
  porSemana[dom] = (porSemana[dom] || 0) + n;
}
const dados = JSON.parse(readFileSync('dados.json', 'utf8'));
const vazio = { commits: null, sono_h: null, treinos: null, posts: null, leitura_h: null };
const primeira = dados.semanas.map(s => s.semana).sort()[0];
for (const [dom, n] of Object.entries(porSemana)) {
  if (dom < primeira) continue;
  let s = dados.semanas.find(x => x.semana === dom);
  if (!s) { s = { semana: dom, ...vazio }; dados.semanas.push(s); }
  s.commits = n;
}
dados.semanas.sort((a, b) => a.semana.localeCompare(b.semana));
// Grava mantendo todas as chaves (meses, semanas...), uma linha por item
const fmtObj = o => JSON.stringify(o).replace(/,"/g, ', "').replace(/":/g, '": ');
const partes = Object.entries(dados).map(([k, v]) => '  ' + JSON.stringify(k) + ': ' +
  (Array.isArray(v) ? (v.length ? '[\n' + v.map(x => '    ' + fmtObj(x)).join(',\n') + '\n  ]' : '[]') : JSON.stringify(v)));
writeFileSync('dados.json', '{\n' + partes.join(',\n') + '\n}\n');
console.log('total', cal.totalContributions, 'semanas', dados.semanas.length);
