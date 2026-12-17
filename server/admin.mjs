import {check,str,number,changed,ACTIVE,hash} from './common.mjs';
import {orders} from './shop.mjs';
import {pictures,pictograms} from '../db/seed.mjs';

export async function dashboard({db,now}){
  const [categories,products,producers,batches,bookings]=await Promise.all([
    db.all('SELECT * FROM categories ORDER BY id'),
    db.all('SELECT * FROM products WHERE archived=0 ORDER BY id DESC'),
    db.all('SELECT * FROM producers ORDER BY id'),
    db.all('SELECT * FROM stock ORDER BY id DESC'),
    orders(db,'admin')
  ]);
  return {categories,products,producers,batches,orders:bookings,pictures,pictograms,now};
}
function batchFields(v){
  const ts=x=>number(x,946684800000,4102444800000);
  const fields={product:number(v.product),producer:number(v.producer),made:ts(v.made),
    departure:ts(v.departure),arrival:ts(v.arrival),expiry:ts(v.expiry),
    storage:str(v.storage,240),capacity:number(v.capacity,1,1000000),withdrawn:number(v.withdrawn,0,1000000),
    goal:number(v.goal,1,1000000),paused:number(v.paused,0,1)};
  check(fields.made<=fields.departure && fields.departure<=fields.arrival && fields.arrival<fields.expiry,
    'Проверьте порядок дат выработки, отправления, прибытия и срока годности');
  check(fields.withdrawn<=fields.capacity,'Списание больше объёма партии');
  return fields;
}
// Имена полей и таблиц задаются программой. Клиент поставляет только параметры.
function fieldsFor(table,v){
  switch(table){
    case 'categories':
      check(pictograms.includes(v.icon),'Выберите значок категории');
      return {name:str(v.name,45),icon:v.icon};
    case 'products':

      return {name:str(v.name,90),category:number(v.category),unit:str(v.unit,30),
        price:number(v.price,1,1000000),description:str(v.description,700),image:v.image};
    case 'producers':
      return {name:str(v.name,90),place:str(v.place,70),about:str(v.about,500)};
    case 'batches': return batchFields(v);
    default: check(false,'Нет такой таблицы',404);
  }
}
export async function edit(ctx,table,id,method){
  const {db,body,now}=ctx;
  if(method==='DELETE'){
    check(id && ['products','categories'].includes(table),'Удаление недоступно');
    if(table==='categories'){
      changed(await db.run(`DELETE FROM categories WHERE id=? AND rev=?
        AND NOT EXISTS(SELECT 1 FROM products WHERE category=? AND archived=0)`,id,number(body.rev),id),
        'Перенесите товары в другую категорию или проверьте версию записи.');
    } else {
      // Снимаем с продажи, сохраняя заказанные позиции и историю цен.
      changed(await db.run(`UPDATE products SET archived=1,rev=rev+1 WHERE id=? AND rev=? AND archived=0
        AND NOT EXISTS(SELECT 1 FROM order_items i JOIN batches b ON i.batch=b.id
          JOIN orders o USING(code) WHERE b.product=? AND o.status IN ${ACTIVE})`,id,number(body.rev),id),
        'У товара есть активная бронь или он уже изменён.');
    }
    return {ok:true};
  }
  check(method===(id?'PUT':'POST'),'Метод недоступен',405);
  if(table==='products'){
    if(body.jpeg){
      // В БД попадает уменьшенная фотография, а не произвольное имя файла.
      const content=str(body.jpeg,475000,40);
      check(/^\/9j\/[a-zA-Z0-9+/]+={0,2}$/.test(content) && content.length%4===0
        && atob(content).endsWith('\xff\xd9'),'Ожидалась фотография JPEG');
      body.image=await hash(content);
      await db.run('INSERT OR IGNORE INTO photos(id,jpeg,created) VALUES (?,?,?)',body.image,content,now);
    }
    check(typeof body.image==='string' && (Object.hasOwn(pictures,body.image) ||
      (/^[a-f0-9]{64}$/.test(body.image) && await db.get('SELECT 1 FROM photos WHERE id=?',body.image))),
      'Выберите изображение');
  }
  const data=fieldsFor(table,body);
  const fields=Object.keys(data),values=Object.values(data);
  if(!id){
    const select=values.map(()=>'?').join(',');
    let condition='';
    if(table==='batches'){
      condition=' WHERE EXISTS(SELECT 1 FROM products WHERE id=? AND archived=0)';
      values.push(data.product);
    }
    changed(await db.run(`INSERT INTO ${table}(${fields.join(',')}) SELECT ${select}${condition}`,...values));
    return {ok:true};
  }
  let guard='',msg;
  const args=[...values,id,number(body.rev)];
  if(table==='products') guard=' AND archived=0';
  if(table==='batches'){
    // Нельзя «перенести» голоса и заказы на чужой продукт или урезать
    // объём ниже уже выданного и забронированного. Менять источник такой партии
    // можно только через новую партию. Для готовых заказов сохраняем доступность.
    guard=` AND EXISTS(SELECT 1 FROM products WHERE id=? AND archived=0)
      AND ? >= (SELECT reserved+issued FROM stock WHERE id=batches.id)
      AND ((product=? AND producer=?) OR
        (NOT EXISTS(SELECT 1 FROM votes WHERE batch=batches.id)
        AND NOT EXISTS(SELECT 1 FROM order_items WHERE batch=batches.id)))
      AND NOT EXISTS(SELECT 1 FROM order_items i JOIN orders o USING(code)
        WHERE i.batch=batches.id AND o.status IN ${ACTIVE} AND
          (?<=? OR (o.status='ready' AND ?>?) OR EXISTS(
           SELECT 1 FROM order_items peer JOIN batches other ON peer.batch=other.id
           WHERE peer.code=i.code AND peer.batch<>i.batch AND (other.expiry<=? OR other.arrival>=?))))`;
    args.push(data.product,data.capacity-data.withdrawn,data.product,data.producer,
      data.expiry,now,data.arrival,now,data.arrival,data.expiry);
    msg='Проверьте версию, остатки и сроки брони. У партии с голосами или заказами нельзя менять товар и поставщика.';
  }
  changed(await db.run(`UPDATE ${table} SET ${fields.map(x=>x+'=?').join(',')},rev=rev+1
    WHERE id=? AND rev=?${guard}`,...args),msg);
  return {ok:true};
}
