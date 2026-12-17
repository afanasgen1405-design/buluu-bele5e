import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { seed } from '../db/seed.mjs';

export const dbFile = process.env.DB_FILE || fileURLToPath(new URL('../data/market.sqlite',import.meta.url));

// Одинаковый узкий контракт для локальной SQLite и размещённого экземпляра D1.
// Внутри транзакции нет await. Другой обработчик не может вклиниться между запросами.
export async function connect(path=dbFile, now=Date.now()) {
  if(path!==':memory:') mkdirSync(dirname(path),{recursive:true});
  const raw=new DatabaseSync(path);
  raw.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;');
  if(!raw.prepare('PRAGMA user_version').get().user_version) {
    raw.exec('BEGIN IMMEDIATE');
    try {
      raw.exec(readFileSync(new URL('../db/schema.sql',import.meta.url),'utf8'));
      raw.exec('PRAGMA user_version=1; COMMIT');
    } catch (e) {raw.exec('ROLLBACK');throw e}
  }
  const db={
    get:(sql,...values)=>raw.prepare(sql).get(...values),
    all:(sql,...values)=>raw.prepare(sql).all(...values),
    run:(sql,...values)=>raw.prepare(sql).run(...values).changes,
    batch(jobs) {
      raw.exec('BEGIN IMMEDIATE');
      try {
        const results=jobs.map(([sql,...args])=>db.run(sql,...args));
        raw.exec('COMMIT');
        return results;
      } catch(e) {raw.exec('ROLLBACK');throw e}
    },
    close:()=>raw.close()
  };
  await seed(db,now);
  return db;
}
