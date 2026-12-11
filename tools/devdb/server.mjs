// Docker nélküli fejlesztői Postgres. Használat:
//   node server.mjs [--port 54329] [--seed]
// Kapcsolat: DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54329/postgres
// Memóriában fut: minden indítás üres adatbázisból, a migrációk (és --seed esetén a demóadat) újrafuttatásával.
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { citext } from '@electric-sql/pglite/contrib/citext';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const port = Number(args[args.indexOf('--port') + 1]) || (args.includes('--port') ? 0 : 54329);
const seed = args.includes('--seed');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'db');

const db = await PGlite.create({ extensions: { citext, btree_gist } });
await db.exec("SET TimeZone = 'Europe/Budapest'");

const upSection = (sql) => {
  const start = sql.indexOf('-- migrate:up');
  const end = sql.indexOf('-- migrate:down');
  return sql.slice(start === -1 ? 0 : start + '-- migrate:up'.length, end === -1 ? undefined : end);
};
for (const f of fs.readdirSync(path.join(root, 'migrations')).filter((f) => f.endsWith('.sql')).sort()) {
  await db.exec(upSection(fs.readFileSync(path.join(root, 'migrations', f), 'utf8')));
  console.log('migráció:', f);
}
if (seed) {
  for (const f of fs.readdirSync(path.join(root, 'seed')).filter((f) => f.endsWith('.sql')).sort()) {
    await db.exec(fs.readFileSync(path.join(root, 'seed', f), 'utf8'));
    console.log('seed:', f);
  }
}

const server = new PGLiteSocketServer({ db, port, host: '127.0.0.1', maxConnections: 20 });
server.addEventListener?.('listening', (e) => console.log('figyel:', JSON.stringify(e.detail)));
await server.start();
console.log(`READY postgresql://postgres:postgres@127.0.0.1:${port}/postgres`);

const stop = async () => { await server.stop(); await db.close(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
