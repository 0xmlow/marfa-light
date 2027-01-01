// Asks OpenSea, through its official API, to re-read tokens whose real GIF is live. Needs OPENSEA_API_KEY.
// Same rules and state file as opensea-refresh.mjs: once after the render, again 30+ minutes later.
import fs from 'node:fs';
const TOKEN = '0x4504570d25b710942bee78b7ff5720950c1fc02d', KEY = process.env.OPENSEA_API_KEY;
const F = `thumbs/opensea-1-${TOKEN}.json`;
if (!KEY) { console.log('opensea: no key, skipped'); process.exit(0); }
const state = fs.existsSync(F) ? JSON.parse(fs.readFileSync(F, 'utf8')) : {};
const ids = Object.keys(JSON.parse(fs.readFileSync(`thumbs/1-${TOKEN}.json`, 'utf8')))
  .filter((id) => state[id] === undefined || (/^\d{4}-/.test(state[id]) && Date.now() - Date.parse(state[id]) > 30 * 60e3));
for (const id of ids) {
  const g = await fetch(`https://0xmlow.github.io/marfa-light/tokens/1/${id}.gif?v=${Date.now()}`, { method: 'HEAD' }).catch(() => null);
  if (!g?.ok || Number(g.headers.get('content-length')) < 100000) { console.log(`opensea: #${id} not live yet, next run`); continue; }
  const r = await fetch(`https://api.opensea.io/api/v2/chain/ethereum/contract/${TOKEN}/nfts/${id}/refresh`, { method: 'POST', headers: { 'x-api-key': KEY } });
  console.log(`opensea: #${id} ${r.status}`);
  if (r.ok) { state[id] = (state[id] ? 'twice:' : '') + new Date().toISOString(); fs.writeFileSync(F, JSON.stringify(state, null, 1) + '\n'); }
}
