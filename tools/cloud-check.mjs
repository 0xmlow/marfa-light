// Is there anything for the cloud job to do? Reads only. Used by .github/workflows/thumbs.yml.
//   node tools/cloud-check.mjs      writes need= and done= to $GITHUB_OUTPUT
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const TOKEN = '0x4504570d25b710942bee78b7ff5720950c1fc02d';
const RPCS = ['https://ethereum-rpc.publicnode.com', 'https://eth.drpc.org', 'https://rpc.mevblocker.io'];
const read = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim();

async function call(data) {
  let last;
  for (const url of RPCS) {
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(15000),
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: TOKEN, data }, 'latest'] }) });
      const j = await r.json();
      if (/^0x[0-9a-f]{64}$/i.test(j.result || '')) return j.result;
      last = new Error(JSON.stringify(j.error || j).slice(0, 200));
    } catch (e) { last = e; }
  }
  throw last;
}

const minted = Number(BigInt(await call('0x18160ddd')));
const traits = read(`thumbs/1-${TOKEN}.json`, {});
const known = read('proposal-site/data/holders.json', { tokens: [] }).tokens;
const why = [];

const missing = Array.from({ length: minted }, (_, i) => i).filter((i) => !traits[i]);
if (missing.length) why.push('pictures to make: ' + missing.join(', '));

const owners = [];
for (let i = 0; i < minted; i += 10) owners.push(...await Promise.all(
  Array.from({ length: Math.min(10, minted - i) }, (_, k) => call('0x6352211e' + (i + k).toString(16).padStart(64, '0')).then((r) => '0x' + r.slice(26).toLowerCase()))));
const moved = owners.flatMap((o, i) => (known[i]?.owner === o ? [] : [i]));
if (moved.length) why.push('new owners for: ' + moved.join(', '));

// gh-pages must hold exactly main:proposal-site, and Cloudflare must have been given that same commit
const heads = Object.fromEntries(git('ls-remote', 'origin', 'refs/heads/gh-pages', 'refs/published/cloudflare').split('\n').filter(Boolean).map((l) => l.split('\t').reverse()));
const pages = heads['refs/heads/gh-pages'];
const api = await fetch(`https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}/git/commits/${pages}`, { headers: { authorization: `Bearer ${process.env.GH_TOKEN}` } });
if (!api.ok) throw new Error('GitHub API ' + api.status);
if ((await api.json()).tree.sha !== git('rev-parse', 'HEAD:proposal-site')) why.push('GitHub Pages is behind main');
if (heads['refs/published/cloudflare'] !== pages) why.push('Cloudflare is behind GitHub Pages');

const os = read(`thumbs/opensea-1-${TOKEN}.json`, {});
const due = Object.keys(traits).filter((id) => os[id] === undefined || (/^\d{4}-/.test(os[id]) && Date.now() - Date.parse(os[id]) > 30 * 60e3));
if (due.length && process.env.HAS_OPENSEA === 'true') why.push('OpenSea refresh for: ' + due.join(', '));
else if (due.length) console.log('::warning::No OPENSEA_API_KEY yet. Press Refresh Metadata on OpenSea by hand for: ' + due.join(', '));

const done = minted >= 111 && !why.length && !due.length;
console.log(`${minted} of 111 minted. ${why.join('; ') || 'nothing to do'}`);
if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `need=${why.length > 0}\ndone=${done}\n`);
