// Чистые функции разметки. Никаких запросов, записи в БД или обработчиков в HTML.
import {icon,esc,rub,pic,now,date,phase,canBuy,badge,states,badgeNumber,shortFarm,countdown,labels,option} from './ui.js';
export const live=s=>s.batches.filter(b=>!b.archived && b.expiry>now() && !b.paused);
export const byID=(s,id)=>s.batches.find(b=>b.id===id);
export const quantity=(s,id)=>s.cart.find(l=>l.batch===id)?.qty||0;
export const total=s=>s.cart.reduce((n,l)=>n+(byID(s,l.batch)?.price||0)*l.qty,0);
const place=b=>`${icon('pin',15)}${esc(b.place)} · ${esc(shortFarm(b.farm))}`;
const itemName=b=>`<strong>${esc(b.name)}</strong> <span class="muted">${esc(b.unit)}</span>`;
const action=(key,id)=>`data-action="${key}" data-id="${id}"`;
export const empty=(text,button='К покупкам',key='close')=>`<div class="empty"><p>${esc(text)}</p>
  <button class="btn soft" data-action="${key}">${esc(button)}</button></div>`;
export function countControl(s,b,long=false){
  const qty=quantity(s,b.id);
  if(qty)return `<div class="stepper">
    <button ${action('less',b.id)} aria-label="Уменьшить количество ${esc(b.name)}">${icon('minus',18)}</button>
    <strong>${qty}</strong>
    <button ${action('more',b.id)} aria-label="Увеличить количество ${esc(b.name)}" ${!canBuy(b)||qty>=Math.min(999,b.available)?'disabled':''}>${icon('plus',18)}</button>
    </div>`;
  if(!canBuy(b))return `<button class="btn soft" disabled>Нет в продаже</button>`;
  return `<button class="btn primary ${long?'':'plus'}" ${action('more',b.id)}
    aria-label="В корзину · ${esc(b.name)}" title="В корзину">${icon('plus',23)}${long?'В корзину':''}</button>`;
}
function timerLine(b){
  if(b.arrival>now())return `До завоза ${countdown(b.arrival)}`;
  if(b.expiry-now()<86400000)return `Годен ещё ${countdown(b.expiry)}`;
  return `До ${date(b.expiry)}`;
}
function heart(s,b){
  const fav=s.favorites.includes(b.product);
  return `<button class="heart icon-btn ${fav?'liked':''}" ${action('favorite',b.product)} aria-pressed="${fav}"
    aria-label="${fav?'Убрать из избранного':'В избранное'} · ${esc(b.name)}">${icon('heart',20)}</button>`;
}
export function card(s,b,i){
  return `<article class="card">
   <div class="photo">${pic(b,i<4)}${badge(b)}${heart(s,b)}</div>
   <div class="card-info">
    <div class="row"><div class="cost">${rub(b.price)} <small>/ ${esc(b.unit)}</small></div>${countControl(s,b)}</div>
    <h3><button class="open-card" ${action('pass',b.id)} aria-label="Паспорт партии · ${esc(b.name)} · ${esc(b.place)}">${esc(b.name)}</button></h3>
    <div class="source">${place(b)}</div>
    <div class="card-stock"><span>${b.available} шт.</span><span>${timerLine(b)}</span></div>
   </div>
  </article>`;
}
export function pickupPanel(s){
  return {title:'Самовывоз в Вилюйске',type:'modal',body:`<div class="stack">
    <div class="notice">${icon('shop',25)}<div><strong>${esc(s.pickup)}</strong><p>Учебная точка выдачи · Время Якутска (UTC+9)</p></div></div>
    <h3>Как забрать заказ</h3>
    <ol class="steps"><li>Выберите партию. Посмотрите срок годности и время прибытия в её паспорте.</li>
    <li>Оформите бронь в корзине. Оплата при получении, предоплаты нет.</li>
    <li>Дождитесь статуса «Готов к выдаче» в «Моих бронях». Покажите код в павильоне до истечения срока годности.</li></ol>
    <p class="hint">Сейчас работает демонстрационный режим. Не приезжайте за тестовыми заказами. Используйте вымышленные контакты.</p>
    </div>`,foot:'<button class="btn primary full" data-action="close">Понятно</button>'};
}
function demand(s,b){
  const on=s.votes.includes(b.id);
  return `<div class="demand">
    <div class="row"><strong>${b.votes>=b.goal?'Квота собрана':'Народная квота'}</strong>
    <span class="mono">${b.votes} / ${b.goal}</span></div>
    <progress max="${b.goal}" value="${Math.min(b.votes,b.goal)}" aria-label="Голоса за партию"></progress>
    <button class="btn ${on?'soft':'outline'} full" ${action('vote',b.id)} aria-pressed="${on}">
    ${icon(on?'check':'people',18)}${on?'Вы поддержали · отозвать голос':'Поддержать партию'}</button>
    </div>`;
}
export function passport(s,b){
  if(!b||!live(s).includes(b))return {title:'Паспорт партии',body:empty('Партия снята с продажи')};
  const stages=[[b.made,'Выработка',b.farm],[b.departure,'Отправление',b.place],[b.arrival,'Точка выдачи',s.pickup]];
  const variants=live(s).filter(a=>a.product===b.product && a.id!==b.id);
  return {title:'Паспорт партии',type:'passport',body:`<div class="pass-layout">
    <div class="pass-left">
      <div class="photo">${pic(b,true)}${badge(b)}${heart(s,b)}</div>
      <div class="pass-name"><small class="mono">ПАРТИЯ ${badgeNumber(b.id)}</small><h2>${esc(b.name)}</h2>
      <p>${esc(b.description)}</p></div>
      <div class="line"><strong>${esc(b.farm)} · ${esc(b.place)}</strong><p class="muted">${esc(b.about)}</p></div>
      ${variants.map(v=>`<button class="plain text-link" ${action('pass',v.id)}>Ещё партия · ${esc(v.place)} · ${date(v.arrival)}</button>`).join('')}
    </div>
    <div class="pass-right">
      <div class="row"><h3>Путь партии</h3><span class="muted small">ЯКТ · UTC+9</span></div>
      <div class="timeline">${stages.map(([time,label,source])=>`<div class="stop ${now()>=time?'done':''}">
        <div class="row"><strong>${label}</strong><time>${date(time,true)}</time></div>
        <span>${esc(source)}</span></div>`).join('')}</div>
      <div class="notice">${icon('clock')}<div><strong>${b.arrival>now()?'До завоза '+countdown(b.arrival):'Срок годности · '+countdown(b.expiry)}</strong>
        <p>Годен до ${date(b.expiry,true)}</p><p>${esc(b.storage)}</p></div></div>
      <div class="stockline">Осталось <b>${b.available}</b> из ${b.capacity} шт. · В брони ${b.reserved}</div>
      <p class="muted small">Голос помогает хозяйству планировать выпуск. Чтобы закрепить товар за собой, оформите бронь.</p>
      ${demand(s,b)}
    </div></div>`,
    foot:`<div class="row purchase"><div class="cost">${rub(b.price)} <small>/ ${esc(b.unit)}</small></div>
    <div class="inline">${countControl(s,b,true)}${canBuy(b)?`<button class="btn ${quantity(s,b.id)?'primary':'soft'}" ${action('quick',b.id)}>Забронировать</button>`:''}</div></div>`};
}
export function conveyor(s,quota){
  const batches=live(s).sort((a,b)=>Number(b.arrival>now())-Number(a.arrival>now())||
    (a.arrival>now()?a.arrival-b.arrival:b.arrival-a.arrival));
  return {title:quota?'Народная квота':'Живые завозы',body:`<p class="muted lead">${quota?
    'Поддержите нужную партию. Цель в голосах задаёт производитель. Голос не резервирует товар и его можно отозвать.':
    'Расписание по времени Якутска. Откройте партию, чтобы проследить её путь и оформить предзаказ.'}</p>
    ${batches.map((b,i)=>`${!quota&&(!i||b.arrival<=now()&&batches[i-1].arrival>now())?
      '<h3 class="group">'+(b.arrival>now()?'Ожидаем':'Уже в Вилюйске')+'</h3>':''}
    <article class="shipment">
      <button class="mini" ${action('pass',b.id)}>${pic(b,i<2)}<span>${itemName(b)}
        <span class="source">${place(b)}</span>${badge(b)}</span></button>
      <div class="row detail"><span>${b.arrival>now()?'Завоз':'Прибытие'} · ${date(b.arrival)}</span>
        <b>${b.arrival>now()?countdown(b.arrival):b.available+' шт.'}</b></div>
      ${quota?demand(s,b):''}
      <div class="row"><strong>${rub(b.price)}</strong>
        <button class="plain text-link" ${action('pass',b.id)}>Паспорт партии</button>${countControl(s,b)}</div>
    </article>`).join('') || empty('Пока нет открытых партий')}`};
}
export function basket(s){
  if(!s.cart.length)return {title:'Корзина',body:empty('Корзина пока пустая')};
  const lines=s.cart.map(l=>({...l,b:byID(s,l.batch)}));
  const ok=lines.every(l=>canBuy(l.b) && l.b.available>=l.qty);
  const latest=Math.max(...lines.map(l=>l.b.arrival)),earliest=Math.min(...lines.map(l=>l.b.expiry));
  return {title:'Корзина',body:`<div class="stack"><div class="notice">${icon('pin')}<div>
    <strong>${esc(s.pickup)}</strong><p>${latest>now()?'Последний завоз · '+date(latest):'Все партии на месте'} · ЯКТ</p></div></div>
    ${lines.map(({b,qty})=>`<article class="cart-row">
      <button class="mini" ${action('pass',b.id)}>${pic(b,true)}<span>${itemName(b)}
        <span class="source">${place(b)}</span><small>${rub(b.price)} за шт. · ${badgeNumber(b.id)}</small></span></button>
      ${!canBuy(b)||b.available<qty?`<p class="error">${canBuy(b)?'Доступно только '+b.available+' шт.':'Уберите недоступную партию'}</p>`:''}
      <div class="row"><button class="plain icon-btn" ${action('remove',b.id)} aria-label="Убрать из корзины">${icon('trash',19)}</button>
      ${countControl(s,b)}<strong>${rub(qty*b.price)}</strong></div></article>`).join('')}
    ${latest>=earliest?'<p class="error">У этих партий нет общего срока выдачи. Оформите их по отдельности.</p>':''}
    <p class="muted">Количество закрепляется за вами после оформления брони. Оплата при получении.</p></div>`,
    foot:`<div class="row summary"><strong>Итого</strong><strong class="cost">${rub(total(s))}</strong></div>
    <button class="btn primary full" data-action="checkout" ${ok&&latest<earliest?'':'disabled'}>Оформить бронь</button>`};
}
const phoneField=`<label class="field">Телефон<input type="tel" name="phone" autocomplete="tel"
    placeholder="+7 900 000-00-00" maxlength="32" required></label>`;
export function checkout(s){
  return {title:'Оформление брони',body:`<form class="stack" id="book">
    <h3>Самовывоз</h3>
    <div class="notice">${icon('shop')}<div>${esc(s.pickup)}<p>Заберите после подтверждения готовности.</p></div></div>
    ${s.cart.map(l=>{const b=byID(s,l.batch);return `<div class="row"><span>${esc(b.name)} · ${l.qty} × ${esc(b.unit)}</span><strong>${rub(b.price*l.qty)}</strong></div>`}).join('')}
    <label class="field">Как к вам обращаться<input name="customer" placeholder="Имя" autocomplete="given-name" minlength="2" maxlength="70" required></label>
    ${phoneField}<div class="hint">Демонстрационная бронь. Укажите вымышленные данные, например Анна и +7 000 000-00-00. Имя и телефон будут сохранены в базе и видны администратору.</div>
    <p class="error" role="alert"></p></form>`,foot:`<button class="btn primary full" form="book">Забронировать за ${rub(total(s))}</button>`};
}
export function orderContent(o,mine=true,receipt=false){
  const expired=o.lines.some(l=>l.expiry<=now());
  return `<article class="order-block"><div class="row">${receipt?'<strong>Ваш заказ</strong>':'<strong class="code">'+esc(o.code)+'</strong>'}
    <span class="order-state ${o.status}">${labels[o.status]}</span></div>
    <p class="muted small">${date(o.created,true)} · ЯКТ</p>
    ${o.lines.map(l=>`<div class="row"><span>${esc(l.name)} × ${l.qty}<small class="sub">${esc(l.source)} · ${badgeNumber(l.batch)}</small></span><b>${rub(l.qty*l.price)}</b></div>`).join('')}
    <div class="row line"><strong>Итого</strong><strong>${rub(o.total)}</strong></div>
    <p>${esc(o.pickup)}</p>
    ${['issued','cancelled'].includes(o.status)?'':`<p class="small muted">${expired?'Истёк срок одной из партий. Выдача недоступна.':
      o.lines.some(l=>l.paused)?'Выдача приостановлена.':(o.status==='ready'?'Покажите код в пункте выдачи.':'Дождитесь статуса «Готов к выдаче».')+
      ' Забрать до '+date(Math.min(...o.lines.map(l=>l.expiry)))+'.'}</p>`}
    ${mine&&['new','confirmed'].includes(o.status)?`<button class="plain danger" ${action('ask-cancel',esc(o.code))}>Отменить бронь</button>`:''}</article>`;
}
export function bookings(orders){
  return {title:'Мои брони',body:`<details class="lookup" ${orders.length?'':'open'}><summary>Найти по коду и телефону</summary>
    <form class="stack" id="lookup"><label class="field">Код брони<input name="code" maxlength="16" required></label>${phoneField}
    <p class="error" role="alert"></p><button class="btn soft">Найти бронь</button></form></details>
    ${orders.map(o=>orderContent(o)).join('')||'<p class="empty">На этом устройстве пока нет броней.</p>'}`};
}
export function filters(s,f){
  return {title:'Фильтры',body:`<form class="stack" id="apply">
    <label class="field">Статус завоза<select name="status">${option('','Все статусы',f.status)}${option('available','Уже в Вилюйске',f.status)}
      ${['fresh','transit','low','planned','sold'].map(k=>option(k,states[k][0],f.status)).join('')}</select></label>
    <label class="field">Производитель<select name="farm">${option('','Все производители',f.farm)}
      ${[...new Set(live(s).map(b=>b.farm))].map(k=>option(k,k,f.farm)).join('')}</select></label>
    <label class="field">Сортировка<select name="sort">
      ${Object.entries({default:'По умолчанию',cheaper:'Сначала дешевле',expensive:'Сначала дороже',popular:'По спросу',fresh:'Сначала свежие'}).map(([v,t])=>option(v,t,f.sort)).join('')}</select></label>
    <div class="pair"><label class="field">Цена от, ₽<input type="number" min="0" max="1000000" name="min" value="${esc(f.min)}"></label>
    <label class="field">Цена до, ₽<input type="number" min="0" max="1000000" name="max" value="${esc(f.max)}"></label></div>
    <p class="error" role="alert"></p>
    <button type="button" class="plain text-link" data-action="reset">Сбросить все фильтры</button></form>`,
    foot:'<button class="btn primary full" form="apply">Показать товары</button>'};
}
