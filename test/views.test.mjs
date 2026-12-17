import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {connect} from '../server/sqlite.mjs';
import {catalog} from '../server/shop.mjs';
// Для проверки чистых шаблонов не нужен сервер или графическая среда.
globalThis.document={querySelector:()=>null};
const ui=await import('../public/js/ui.js');
const view=await import('../public/js/views.js');

test('Живые статусы проходят все этапы по местному расписанию',()=>{
  const b={departure:50,arrival:120,expiry:36000000,capacity:18,available:10};
  assert.equal(ui.phase(b,1),'planned');
  assert.equal(ui.phase(b,50),'transit');
  assert.equal(ui.phase(b,120),'fresh');
  assert.equal(ui.phase({...b,available:2},200),'low');
  assert.equal(ui.phase(b,30000000),'here');
  assert.equal(ui.phase({...b,paused:1},30000000),'hold');
  assert.equal(ui.phase(b,36000000),'expired');
  assert.match(ui.date(Date.UTC(2026,1,1,20,5)),/05:05/);
});
test('В каталоге и каждой панели используются реальные данные SQLite',async t=>{
  const db=await connect(':memory:');t.after(()=>db.close());
  const s=await catalog({db,visitor:'demo-1',now:Date.now()});
  const first=s.batches[0];
  const cards=s.batches.map((b,i)=>view.card(s,b,i)).join('');
  assert.equal((cards.match(/class="card"/g)||[]).length,17);
  for(const name of ['Только что привезли','Осталось мало','Скоро партия','В пути из наслега'])assert.ok(cards.includes(name));
  const html=view.passport(s,first).body;
  for(const value of [first.name,first.farm,first.storage,s.pickup,'Годен до','data-action="vote"'])assert.ok(html.includes(value));
  assert.match(view.conveyor(s,false).body,/data-timer/);
  assert.match(view.conveyor(s,true).body,/progress/);
  s.cart=[{batch:1,qty:2}];assert.equal(view.total(s),320);
  assert.match(view.basket(s).foot,/320/);
  assert.match(view.checkout(s).body,/name="phone"/);
  assert.ok(view.card(s,{...first,name:'Мёд <цветочный>'},0).includes('&lt;цветочный&gt;'));
});
test('Отдельные стили, модули, шрифты и ресурсы без внешних CDN',()=>{
  const file=path=>new URL('../public/'+path,import.meta.url);
  for(const path of ['index.html','admin.html']){
    const html=readFileSync(file(path),'utf8');
    assert.doesNotMatch(html,/<style|\sstyle=|\sonclick=|https?:\/\//i);
    for(const src of html.matchAll(/(?:src|href)="\/((?:assets|js|css)\/[^"]+)"/g))assert.ok(existsSync(file(src[1])));
  }
  const css=readFileSync(file('css/styles.css'),'utf8');
  for(const src of css.matchAll(/url\("(\.\.\/assets\/[^"]+)"\)/g))assert.ok(existsSync(new URL(src[1],file('css/styles.css'))));
});
