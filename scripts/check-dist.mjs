// Fails when the release build contains development tools or files that must not be published.
import { readFileSync, readdirSync, statSync } from 'node:fs';
const files = readdirSync('dist', { recursive: true }).map((f) => String(f).replaceAll('\\', '/')).filter((f) => statSync(`dist/${f}`).isFile()), bad = [];
let bytes = 0;
for (const f of files) {
  bytes += statSync(`dist/${f}`).size;
  if (/\.(map|ts|env|md)$|viewer|dashboard|AGENT_/i.test(f) && !f.startsWith('licenses/')) bad.push(`unwanted file: ${f}`);
  if (!/\.(js|html|css|json|txt|svg)$/.test(f)) continue;
  const text = readFileSync(`dist/${f}`, 'utf8');
  for (const [name, re] of [['inspection handle', /\bdbg:\s*\{/], ['source map link', /\/\/# sourceMappingURL=(?!data:)\S+\.map/], ['local path', /\b[A-Z]:\\\\?(Users|PROJECT)|[A-Z]:\/(Users|PROJECT)/]])
    if (re.test(text)) bad.push(`${name} in ${f}`);
}
if (!files.includes('index.html')) bad.push('index.html is missing');
console.log(`${files.length} files, ${(bytes / 1048576).toFixed(1)} MB`);
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
