// Проверка собранного Worker с D1-совместимым интерфейсом поверх настоящей SQLite.
// Учитываются лимиты числа параметров на выражение и атомарность batch.
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../dist/server/index.js';
const db=new DatabaseSync(':memory:');
db.exec('PRAGMA foreign_keys=ON');
for(const sql of readFileSync(new URL('../drizzle/0000_market.sql',import.meta.url),'utf8').split('--> statement-breakpoint'))db.exec(sql);
const DB={
  prepare(sql){
    const stmt=db.prepare(sql);let params=[];
    return {
      bind(...p){assert.ok(p.length<=100);params=p;return this},
      async first(){return stmt.get(...params)||null},
      async all(){return {results:stmt.all(...params)}},
      async run(){return {meta:stmt.run(...params)}}
    };
  },
  async batch(jobs){
    db.exec('BEGIN IMMEDIATE');
    try{const values=await Promise.all(jobs.map(q=>q.run()));db.exec('COMMIT');return values}
    catch(e){db.exec('ROLLBACK');throw e}
  }
};
let cookie='';
async function request(path,body){
  const r=await worker.fetch(new Request('https://example.test'+path,{method:body?'POST':'GET',
    headers:{'oai-authenticated-user-id':'private-preview','X-Buluu':'1','Content-Type':'application/json',cookie},
    body:body?JSON.stringify(body):undefined}),{DB});
  if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];
  assert.equal(r.status,200,path);
  return path.startsWith('/api/')?r.json():r.arrayBuffer();
}
for(const path of ['/','/admin','/assets/img/valley.webp','/js/app.js','/css/styles.css'])assert.ok((await request(path)).byteLength>1000);
assert.equal((await request('/api/shop')).batches.length,17);
const s=await request('/api/cart',{id:4,qty:3});
const body={customer:'Тест',phone:'+70000000000',nonce:crypto.randomUUID(),lines:[{...s.batches[3],qty:3}]};
const order=await request('/api/orders',body);assert.equal(order.total,1080);
await request('/api/admin/setup',{login:'admin',password:crypto.randomUUID()});
const data=await request('/api/admin/data');assert.equal(data.orders.length,6);
assert.equal(data.batches.find(b=>b.id===4).available,26);
db.close();
console.log('Проверено содержимое сборки, миграция, начальное заполнение, заказ и кабинет');
