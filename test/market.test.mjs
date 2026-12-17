// npm test. Временная база для каждого сценария, без сетевых обращений.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {connect} from '../server/sqlite.mjs';
import {api} from '../server/api.mjs';
import {createApp} from '../server.mjs';
import {seed,pictures} from '../db/seed.mjs';
import {Readable} from 'node:stream';

function client(db,env={}){
  const cookies=new Map();
  return async(path,body,expected=200,method=body?'POST':'GET',headers={})=>{
    const req=new Request('http://localhost/api/'+path,{method,headers:{
      'X-Buluu':'1','Content-Type':'application/json',
      cookie:[...cookies].map(([k,v])=>k+'='+v).join('; '),...headers},body:body?JSON.stringify(body):undefined});
    const result=await api(req,db,env);
    for(const entry of result.headers.getSetCookie()){
      const [k,v]=entry.split(';')[0].split('=');
      cookies.set(k,v);
    }
    const value=await result.json();
    assert.equal(result.status,expected,path+' '+JSON.stringify(value).slice(0,200));
    return value;
  };
}
async function fixture(t){
  const db=await connect(':memory:');
  t.after(()=>db.close());
  return {db,user:client(db),other:client(db)};
}
const credentials={login:'admin',password:'test-'+crypto.randomUUID()};
async function admin(db){
  const a=client(db);
  await a('admin/setup',credentials);
  return a;
}
async function prepare(user,id=1,qty=1){
  const s=await user('cart',{id,qty});
  return {customer:'Тестовый покупатель',phone:'+7 (000) 000-00-00',nonce:crypto.randomUUID(),
    lines:s.cart.map(line=>({...s.batches.find(b=>b.id===line.batch),qty:line.qty}))};
}
const stock=(db,id)=>db.get('SELECT * FROM stock WHERE id=?',id);
test('Повторный seed, целостность, локальные иллюстрации и 5 статусов',async t=>{
  const {db}=await fixture(t);await seed(db);
  assert.equal(db.get('PRAGMA integrity_check').integrity_check,'ok');
  assert.equal(db.all('PRAGMA foreign_key_check').length,0);
  assert.equal(db.all('SELECT * FROM products').length,16);
  assert.equal(db.all('SELECT * FROM batches').length,17);
  assert.equal(db.all('SELECT DISTINCT status FROM orders').length,5);
  assert.equal(stock(db,3).available,3);
  assert.equal(stock(db,6).reserved,0);
  for(const key of Object.keys(pictures))assert.ok(readFileSync(new URL('../public/assets/img/'+key+'.webp',import.meta.url)).length>1000);
});
test('Раздельные корзины, повторное голосование и отзыв, избранное, тема',async t=>{
  const {db,user,other}=await fixture(t);
  const old=stock(db,4);
  await user('vote',{id:4,on:true});await user('vote',{id:4,on:true});
  assert.equal(stock(db,4).votes,old.votes+1);
  assert.equal(stock(db,4).available,old.available);
  await user('vote',{id:4,on:false});
  assert.equal(stock(db,4).votes,old.votes);
  await user('favorite',{id:1,on:true});await user('theme',{theme:'dark'});await prepare(user,1,2);
  const s=await user('shop');assert.deepEqual(s.favorites,[1]);assert.equal(s.theme,'dark');
  const second=await other('shop');assert.equal(second.cart.length,0);assert.equal(second.favorites.length,0);
  await user('cart',{id:3,qty:20},409);
  await user('cart',{id:1,qty:-1},400);
});
test('Чужие брони, поиск по коду и номеру, приватность, повторный запрос и отмена',async t=>{
  const {db,user,other}=await fixture(t);
  await prepare(user,1,2);
  const request=await prepare(user,2,1);
  await user('orders',{...request,phone:'123'},400);
  const order=await user('orders',request);
  assert.equal(order.total,1210);assert.equal(order.lines.length,2);
  assert.equal(order.code,(await user('orders',request)).code);
  assert.equal(stock(db,1).available,21);
  assert.equal((await user('shop')).cart.length,0);
  assert.deepEqual(await other('orders'),[]);
  const {code}=order;
  await other('lookup',{code,phone:'+70000000001'},404);
  const found=await other('lookup',{code,phone:request.phone});
  assert.equal(found.code,code);assert.ok(!('phone' in found));assert.ok(!('customer' in found));
  await other('cancel',{code,status:'cancelled'},403);
  await user('cancel',{code,status:'issued'},403);
  await user('cancel',{code,status:'cancelled'});
  await user('cancel',{code,status:'cancelled'},403);
  assert.equal(stock(db,1).available,23);
});
test('Две заявки на последние три упаковки. Победитель только один',async t=>{
  const {db,user,other}=await fixture(t);
  const [a,b]=await Promise.all([prepare(user,3,3),prepare(other,3,3)]);
  const result=await Promise.allSettled([user('orders',a),other('orders',b)]);
  assert.equal(result.filter(x=>x.status==='fulfilled').length,1);
  assert.equal(stock(db,3).available,0);
  assert.equal(db.get("SELECT count(*) n FROM orders WHERE code NOT LIKE 'DEMO%'").n,1);
  const loser=result[0].status==='rejected'?user:other;
  assert.equal((await loser('shop')).cart.length,1);
});
test('Устаревшая цена, количество и версия не проходят проверку. Заказ атомарен',async t=>{
  const {db,user}=await fixture(t);
  await prepare(user,3,1);
  const req=await prepare(user,1,2);
  for(const key of ['price','qty','rev','product_rev','farm_rev']){
    const clone=structuredClone(req);clone.lines[0][key]++;
    await user('orders',clone,409);
  }
  db.run('UPDATE batches SET withdrawn=15 WHERE id=3');
  await user('orders',req,409);
  assert.equal(stock(db,1).available,23);
  assert.equal((await user('shop')).cart.length,2);
  assert.equal((await user('orders')).length,0);
});
test('Закрытые, просроченные и несовместимые партии',async t=>{
  const {db,user}=await fixture(t);
  db.run('UPDATE batches SET paused=1 WHERE id=1');await user('cart',{id:1,qty:1},409);
  db.run('UPDATE batches SET expiry=? WHERE id=3',Date.now()+60000);
  await prepare(user,3);const request=await prepare(user,4);
  await user('orders',request,409);
  db.run('UPDATE batches SET expiry=? WHERE id=3',Date.now()-1);
  await user('cart',{id:3,qty:1},409);
  await user('cart',{id:3,qty:0});
  assert.ok(!(await user('shop')).batches.some(b=>b.id===3));
});
test('Серверная авторизация, ошибка входа, запрет повторной установки и отзыв сессии',async t=>{
  const {db,user}=await fixture(t);
  await user('admin/data',undefined,401);
  await user('admin/products',{name:'X'},401);
  await user('admin/setup',credentials,403,'POST',{'sec-fetch-site':'cross-site'});
  await user('admin/setup',credentials,403,'POST',{'x-buluu':''});
  assert.ok((await user('admin/session')).setup);
  const a=await admin(db);
  await user('admin/setup',credentials,409);
  assert.notEqual(db.get('SELECT digest FROM admins').digest,credentials.password);
  await user('admin/login',{login:'admin',password:'wrong'},401);
  await a('admin/logout',{});await a('admin/data',undefined,401);
  await user('admin/login',credentials);await user('admin/data');
  db.run('UPDATE sessions SET expires=0');await user('admin/data',undefined,401);
});
test('Приватная веб-версия связывает администратора с владельцем',async t=>{
  const {db}=await fixture(t);
  const owner=client(db,{hosted:true,identity:'owner'}), stranger=client(db,{hosted:true,identity:'second'});
  await client(db,{hosted:true})('admin/setup',credentials,403);
  await owner('admin/setup',credentials);await owner('admin/data');
  await stranger('admin/login',credentials,401);
  await owner('favorite',{id:3,on:true});
  assert.deepEqual((await client(db,{hosted:true,identity:'owner'})('shop')).favorites,[3]);
});
test('Полная цепочка выдачи, защита от перепрыгивания статусов и преждевременной выдачи',async t=>{
  const {db,user}=await fixture(t);const a=await admin(db);
  const {code}=await user('orders',await prepare(user));
  const move=(status,n=200)=>a('admin/status',{code,status},n);
  await move('issued',409);await move('confirmed');await move('ready');await move('issued');
  assert.equal(stock(db,1).issued,1);assert.equal(stock(db,1).available,22);
  await move('cancelled',409);
  await a('admin/status',{code:'DEMO01',status:'confirmed'});
  await a('admin/status',{code:'DEMO01',status:'ready'},409);
  await a('admin/status',{code:'DEMO01',status:'cancelled'});
  assert.equal(stock(db,4).available,30);
});
test('Жизненный цикл категории, товара, производителя и партии, защита версий',async t=>{
  const {db,user}=await fixture(t);const a=await admin(db);
  await a('admin/categories',{name:'Мёд',icon:'jar'});
  await a('admin/categories/8',{name:'Мёд и сиропы',icon:'jar',rev:1},200,'PUT');
  await a('admin/categories/8',{name:'Мёд',icon:'jar',rev:1},409,'PUT');
  const product={category:8,name:'Сироп',price:390,unit:'350 мл',description:'Брусника',image:'jam'};
  await a('admin/products',product);
  await a('admin/products/17',{...product,price:420,rev:1},200,'PUT');
  await a('admin/categories/8',{rev:2},409,'DELETE');
  await a('admin/producers',{name:'Пример',place:'Хампа',about:'Цех'});
  await a('admin/producers/8',{name:'Лес',place:'Хампа',about:'Цех',rev:1},200,'PUT');
  const b={...stock(db,1),product:17,producer:8};
  await a('admin/batches',{...b,arrival:b.expiry},400);
  await a('admin/batches',b);
  await a('admin/batches/18',{...b,capacity:8},200,'PUT');
  assert.equal(stock(db,18).available,6);assert.equal(stock(db,18).price,420);
  await user('orders',await prepare(user,18,3));
  await a('admin/batches/18',{...b,rev:2,capacity:3},409,'PUT');
  await a('admin/products/17',{rev:2},409,'DELETE');
  const code=(await user('orders'))[0].code;
  await a('admin/status',{code,status:'cancelled'});
  await a('admin/products/17',{rev:2},200,'DELETE');
  await a('admin/categories/8',{rev:2},200,'DELETE');
  assert.ok(!(await user('shop')).batches.some(v=>v.product===17));
  assert.equal((await user('orders'))[0].total,1260);
  assert.equal(db.all('PRAGMA foreign_key_check').length,0);
});
test('Переоткрытие реального файла сохраняет данные и первоначальное расписание',async()=>{
  const dir=mkdtempSync(join(process.cwd(),'.buluu-test-'));
  try{
    const path=join(dir,'market.sqlite');
    const db=await connect(path),arrival=stock(db,1).arrival;
    const user=client(db);const o=await user('orders',await prepare(user));db.close();
    const copy=await connect(path,Date.now()+4*86400000);
    assert.equal(stock(copy,1).arrival,arrival);assert.equal(stock(copy,1).available,22);
    assert.equal(copy.get('SELECT status FROM orders WHERE code=?',o.code).status,'new');copy.close();
  }finally{rmSync(dir,{recursive:true,force:true})}
});
test('Транспорт HTTP отдаёт только public и закрывает кабинет на уровне API',async t=>{
  const {db}=await fixture(t);const server=createApp(db);
  const get=url=>new Promise(resolve=>{
    const req=Readable.from([]);Object.assign(req,{url,method:'GET',headers:{host:'localhost'}});
    const res={writeHead(status,headers){this.status=status;this.headers=headers},
      end(content){resolve({status:this.status,headers:this.headers,content:String(content)})}};
    server.emit('request',req,res);
  });
  const index=await get('/');
  assert.match(index.content,/css\/styles.css/);assert.match(index.content,/js\/app.js/);
  assert.match((await get('/admin')).content,/data-page="admin"/);
  for(const path of ['/data/market.sqlite','/db/schema.sql','/server/api.mjs','/..%2fserver.mjs'])
    assert.equal((await get(path)).status,404);
  assert.equal((await get('/api/admin/data')).status,401);
  assert.ok(JSON.parse((await get('/api/shop')).content).batches.length);
});
