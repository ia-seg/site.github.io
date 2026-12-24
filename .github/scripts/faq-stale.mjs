// Verifica o faq.json e abre (ou atualiza) uma Issue no GitHub listando as respostas
// vencidas ou prestes a vencer. Roda no GitHub Actions (gratuito para repositórios públicos).
// Teste local: DRY_RUN=1 FAQ_PATH=faq.json node faq-stale.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const FAQ_PATH = process.env.FAQ_PATH || 'faq.json';
const WARN_DAYS = 14;                        // avisa com 14 dias de antecedência
const TITLE = 'Revisão pendente do FAQ de segurança';

const data = JSON.parse(readFileSync(FAQ_PATH, 'utf-8'));
const days = (iso) => { const [y, m, d] = iso.split('-').map(Number); return Math.floor((Date.now() - new Date(y, m - 1, d)) / 864e5); };

const rows = data.items.map((it) => {
  const limit = it.review_days || 180, age = days(it.updated);
  return { id: it.id, q: it.q, updated: it.updated, late: age - limit, left: limit - age };
});
const overdue = rows.filter((r) => r.left < 0).sort((a, b) => a.left - b.left);
const soon = rows.filter((r) => r.left >= 0 && r.left <= WARN_DAYS).sort((a, b) => a.left - b.left);

if (!overdue.length && !soon.length) { console.log('Nada a revisar.'); process.exit(0); }

const fmt = (iso) => iso.split('-').reverse().join('/');
const line = (r, txt) => `- [ ] **${r.q}** (\`${r.id}\`) — última revisão em ${fmt(r.updated)} · ${txt}`;
const body = [
  'Itens do FAQ que precisam de revisão. Abra `faq-editor.html`, carregue o `faq.json`, revise as fontes, marque como revisado e envie o arquivo atualizado.',
  '',
  `### Vencidos (${overdue.length})`,
  ...(overdue.length ? overdue.map((r) => line(r, `vencido há ${-r.left} dia(s)`)) : ['_Nenhum._']),
  '',
  `### Vencem em até ${WARN_DAYS} dias (${soon.length})`,
  ...(soon.length ? soon.map((r) => line(r, `vence em ${r.left} dia(s)`)) : ['_Nenhum._']),
  '',
  '_Esta tarefa é atualizada automaticamente toda semana._',
].join('\n');

if (process.env.DRY_RUN) { console.log(body); process.exit(0); }

const gh = (...args) => execFileSync('gh', args, { encoding: 'utf-8' }).trim();
writeFileSync('/tmp/faq-issue.md', body);
const found = JSON.parse(gh('issue', 'list', '--state', 'open', '--search', `"${TITLE}" in:title`, '--json', 'number,title'))
  .find((i) => i.title === TITLE);
if (found) { gh('issue', 'edit', String(found.number), '--body-file', '/tmp/faq-issue.md'); console.log('Issue atualizada #' + found.number); }
else { console.log(gh('issue', 'create', '--title', TITLE, '--body-file', '/tmp/faq-issue.md')); }
