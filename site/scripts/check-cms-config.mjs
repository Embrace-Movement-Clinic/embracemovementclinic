// Guard for the website editor's settings (public/admin/config.yml). The editor refuses to open at
// all if a collection (Services, Team, News…) or a field is defined twice, and an ordinary YAML
// reader doesn't notice: it silently keeps the last copy. That happened once (21 Nov 2026), so
// this check runs before every build and stops it with a clear message instead. The live site
// then stays on its last good version until the file is fixed.
// Usage: node scripts/check-cms-config.mjs
import { readFile } from 'node:fs/promises';

const text = await readFile('public/admin/config.yml', 'utf8');
const problems = [];

// Collection names: always checkable, with no extra packages (each is "  - name: …" under collections).
const collections = [...text.matchAll(/^ {2}- name: (\S+)\s*$/gm)].map((m) => m[1]);
const repeated = collections.filter((n, i) => collections.indexOf(n) !== i);
if (repeated.length) problems.push(`collections defined more than once: ${[...new Set(repeated)].join(', ')}`);

// Repeated keys and fields anywhere, using the YAML reader Astro already installs, if it's there.
try {
  const { parseDocument } = await import('yaml');
  const doc = parseDocument(text, { uniqueKeys: true });
  for (const e of doc.errors) problems.push(`YAML: ${e.message.split('\n')[0]}`);
  const config = doc.toJS() ?? {};
  const checkFields = (fields, where) => {
    if (!Array.isArray(fields)) return;
    const names = fields.map((f) => f?.name);
    for (const n of new Set(names.filter((x, i) => x && names.indexOf(x) !== i))) problems.push(`field "${n}" defined more than once in ${where}`);
    for (const f of fields) {
      checkFields(f?.fields, `${where} → ${f?.name}`);
      checkFields(f?.field?.fields, `${where} → ${f?.name}`);
    }
  };
  for (const c of config.collections ?? []) {
    checkFields(c.fields, c.name);
    for (const file of c.files ?? []) checkFields(file.fields, `${c.name} → ${file.name}`);
  }
} catch (e) {
  if (e?.code !== 'ERR_MODULE_NOT_FOUND') throw e;
}

if (problems.length) {
  console.error('✗ public/admin/config.yml would stop the website editor (/admin) from opening:');
  for (const p of problems) console.error('  ' + p);
  process.exit(1);
}
console.log(`✓ Editor settings: ${collections.length} collections, none repeated`);
