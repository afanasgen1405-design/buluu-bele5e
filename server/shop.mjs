import {check,number,str,changed,token,pickup,transitions} from './common.mjs';
import {limit} from './auth.mjs';

// Корзина — намерение. Единственный источник количества к продаже — представление stock.
export async function catalog({db,visitor,now}){
  const [categories,batches,cart,favorites,votes,preferences]=await Promise.all([
    db.all('SELECT * FROM categories ORDER BY id'),
    db.all(`SELECT * FROM stock WHERE (archived=0 AND expiry>?) OR id IN
      (SELECT batch FROM cart WHERE visitor=?) ORDER BY id`,now,visitor),
    db.all('SELECT batch,qty FROM cart WHERE visitor=? ORDER BY batch',visitor),
    db.all('SELECT product FROM favorites WHERE visitor=?',visitor),
    db.all('SELECT batch FROM votes WHERE visitor=?',visitor),
    db.get('SELECT theme FROM visitors WHERE id=?',visitor)
  ]);
  return {now,categories,batches,cart,favorites:favorites.map(x=>x.product),
    votes:votes.map(x=>x.batch),theme:preferences?.theme,pickup};
}
export function normalizePhone(value){
  const phone=str(value,32).replace(/[\s()\-]/g,'');
  check(/^(?:\+7|7|8)\d{10}$/.test(phone),'Введите номер в формате +7 900 000-00-00');
  return '+7'+phone.slice(-10);
}
export async function updateShop(ctx,action){
  const {db,body,visitor,now}=ctx;
  if(action==='theme'){
    check(['light','dark'].includes(body.theme));
    await db.run('UPDATE visitors SET theme=? WHERE id=?',body.theme,visitor);
    return {theme:body.theme};
  }
  const id=number(body.id);
  if(action==='cart'){
    const qty=number(body.qty,0,999);
    if(!qty)await db.run('DELETE FROM cart WHERE visitor=? AND batch=?',visitor,id);
    else changed(await db.run(`INSERT INTO cart(visitor,batch,qty)
        SELECT ?,id,? FROM stock WHERE id=? AND archived=0 AND paused=0 AND expiry>? AND available>=?
        ON CONFLICT(visitor,batch) DO UPDATE SET qty=excluded.qty`,visitor,qty,id,now,qty),
      'Столько упаковок уже нет. Проверьте остаток.');
  } else {
    check(typeof body.on==='boolean');
    if(action==='favorite'){
      if(body.on) await db.run(`INSERT OR IGNORE INTO favorites(visitor,product)
        SELECT ?,id FROM products WHERE id=? AND archived=0`,visitor,id);
      else await db.run('DELETE FROM favorites WHERE visitor=? AND product=?',visitor,id);
    } else {
      if(body.on) await db.run(`INSERT OR IGNORE INTO votes(visitor,batch,ts)
        SELECT ?,id,? FROM stock WHERE id=? AND expiry>? AND paused=0 AND archived=0`,visitor,now,id,now);
      else await db.run('DELETE FROM votes WHERE visitor=? AND batch=?',visitor,id);
    }
  }
  return catalog(ctx);
}

// Код идентифицирует бронь на выдаче. Для просмотра с другого устройства дополнительно
// нужен полный номер телефона. В публичный ответ не попадают контакты покупателя.
export async function orders(db,mode,value){
  const [where,args]=mode==='admin'?['',[]]:
    mode==='visitor'?['WHERE o.visitor=?',[value]]:['WHERE o.code=?',[value]];
  const rows=await db.all(`SELECT o.code,o.created,o.status,o.updated,
    ${mode==='admin'?'o.phone,o.customer,':''}
    i.name,i.unit,i.batch,i.price,i.qty,i.source,b.arrival,b.expiry,b.paused
    FROM orders o JOIN order_items i USING(code) JOIN batches b ON b.id=i.batch
    ${where} ORDER BY o.created DESC,o.code,i.batch`,...args);
  const items=new Map();
  for(const {code,status,created,updated,phone,customer,...line} of rows){
    if(!items.has(code))items.set(code,{code,status,created,updated,phone,customer,lines:[],total:0,pickup});
    const order=items.get(code);
    order.lines.push(line);
    order.total+=line.qty*line.price;
  }
  return [...items.values()];
}
export async function lookup({db,body,visitor,now}){
  await limit(db,'lookup:'+visitor,now,12,600000);
  const code=str(body.code,16).toUpperCase(),phone=normalizePhone(body.phone);
  check(await db.get('SELECT code FROM orders WHERE code=? AND phone=?',code,phone),
    'Бронь с таким кодом и телефоном не найдена',404);
  return (await orders(db,'code',code))[0];
}
export async function checkout({db,body,now,visitor}){
  const customer=str(body.customer,70,2),phone=normalizePhone(body.phone);
  const nonce=str(body.nonce,70,16);
  const prior=await db.get('SELECT code FROM orders WHERE visitor=? AND nonce=?',visitor,nonce);
  if(prior)return (await orders(db,'code',prior.code))[0];
  await limit(db,'order:'+visitor,now,30,3600000);
  check(Array.isArray(body.lines) && body.lines.length>0 && body.lines.length<=100,'Проверьте корзину');
  const expected=body.lines.map(l=>{
    check(l && typeof l==='object');
    return [number(l.id),number(l.qty,1,999),number(l.price),number(l.rev),number(l.product_rev),number(l.farm_rev)];
  });
  const code=token(5).toUpperCase();
  // Сравниваем снимок, видимый клиенту, со ВСЕЙ корзиной в той же транзакции,
  // где создаётся заказ. Цены для записи читаются только из БД. Две одновременные
  // заявки на последний товар не могут обе пройти проверку stock.
  const result=await db.batch([
    [`INSERT OR IGNORE INTO orders(code,visitor,nonce,customer,phone,created,status,updated)
      SELECT ?,?,?,?,?,?,'new',?
      FROM cart c JOIN stock s ON s.id=c.batch WHERE c.visitor=?
      GROUP BY c.visitor HAVING COUNT(*)=? AND COUNT(*)>0 AND MAX(s.arrival)<MIN(s.expiry)
        AND MIN(CASE WHEN s.available>=c.qty AND s.archived=0 AND s.paused=0 AND s.expiry>?
          AND json_array(s.id,c.qty,s.price,s.rev,s.product_rev,s.farm_rev)
            IN (SELECT value FROM json_each(?)) THEN 1 ELSE 0 END)=1`,
      code,visitor,nonce,customer,phone,now,now,visitor,expected.length,now,JSON.stringify(expected)],
    [`INSERT INTO order_items(code,batch,name,unit,price,qty,source)
      SELECT ?,s.id,s.name,s.unit,s.price,c.qty,s.farm||' · '||s.place
      FROM cart c JOIN stock s ON s.id=c.batch WHERE c.visitor=?
      AND EXISTS(SELECT 1 FROM orders WHERE code=? AND visitor=? AND nonce=?)`,code,visitor,code,visitor,nonce],
    [`DELETE FROM cart WHERE visitor=? AND EXISTS(
      SELECT 1 FROM orders WHERE code=? AND visitor=? AND nonce=?)`,visitor,code,visitor,nonce]
  ]);
  const saved=result[0]?code:(await db.get('SELECT code FROM orders WHERE visitor=? AND nonce=?',visitor,nonce))?.code;
  check(saved,'Изменились условия или остатки партии. Обновите корзину и проверьте, пересекаются ли сроки выдачи.',409);
  return (await orders(db,'code',saved))[0];
}

// Переход статуса использует сравнение с ожидаемым состоянием. Возврат остатка
// при отмене происходит автоматически, а повторная отмена не создаёт лишний товар.
export async function changeStatus({db,now,body,visitor},admin=false){
  const code=str(body.code,16).toUpperCase();
  const old=await db.get('SELECT status,visitor FROM orders WHERE code=?',code);
  check(old && (admin || (old.visitor===visitor && ['new','confirmed'].includes(old.status)
    && body.status==='cancelled')),'Изменение этой брони недоступно',403);
  const status=body.status;
  check(transitions[old.status].includes(status),'Этот переход статуса недоступен',409);
  const ready=['issued','ready'].includes(status);
  changed(await db.run(`UPDATE orders SET status=?,updated=? WHERE code=? AND status=?
    AND (?='cancelled' OR NOT EXISTS(
      SELECT 1 FROM order_items i JOIN batches b ON i.batch=b.id WHERE i.code=orders.code
        AND (b.expiry<=? OR (?=1 AND (b.paused=1 OR b.arrival>?)))))`,
      status,now,code,old.status,status,now,Number(ready),now),
    'Проверьте статус, срок годности и прибытие всех партий. Приостановленные партии выдавать нельзя.');
  return {code,status};
}
