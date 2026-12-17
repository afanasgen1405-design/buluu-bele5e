import {$,$$,api,show,close,toast,esc,icon,syncTime,now,pic,rub,date,labels,option,phase,badge,badgeNumber,photoURL} from './ui.js';

const names={overview:'Сводка',orders:'Брони',batches:'Партии',products:'Товары',categories:'Категории',producers:'Хозяйства'};
const singular={products:'товар',categories:'категорию',batches:'партию',producers:'хозяйство'};
const nextStatus={new:'confirmed',confirmed:'ready',ready:'issued'};
const actionText={confirmed:'Подтвердить',ready:'Готов к выдаче',issued:'Выдать',cancelled:'Отменить'};
const symbolNames={grid:'Витрина',milk:'Молоко',meat:'Мясо',bread:'Хлеб',fish:'Рыба',berry:'Ягоды',cup:'Стакан',box:'Коробка',leaf:'Лист',shop:'Магазин',jar:'Банка',wheat:'Колос'};
const root=$('#admin'),panel=$('#panel');
let data,tab='overview',filter='',status='',busy=false,run=0;
const isActive=o=>Object.hasOwn(nextStatus,o.status);
const available=()=>data.batches.filter(b=>!b.archived && !b.paused && b.expiry>now());
const total=(list,field)=>list.reduce((sum,b)=>sum+b[field],0);
const helpers=(id,label='Изменить')=>`<button class="btn outline compact" data-action="edit" data-id="${id}">${icon('edit',16)}${label}</button>`;
const tag=s=>`<span class="order-state ${s}">${labels[s]}</span>`;
const itemImage=b=>`<div class="tile-img">${pic(b)}</div>`;
const blank=()=>'<div class="empty">Записей пока нет</div>';
const meter=(v,max)=>`<progress value="${v}" max="${Math.max(v,max,1)}" aria-label="${v} из ${max}"></progress>`;
const visible=text=>String(text).toLowerCase().includes(filter.toLowerCase().trim());

function loginForm(setup){
  data=null;
  close();
  $('#logout').hidden=true;
  root.innerHTML=`<section class="auth-box">
    <img src="/assets/mark.svg" width="56" height="56" alt="">
    <h1>${setup?'Первый вход':'Кабинет'}</h1>
    <p class="muted">${setup?'Задайте пароль администратора этой базы. Сохраните его для следующих входов.':'Войдите для управления витриной и заказами.'}</p>
    <form class="stack" id="login" data-setup="${setup}">
      <label class="field">Логин<input name="login" value="admin" required autocomplete="username" ${setup?'readonly':''}></label>
      <label class="field">Пароль<input type="password" name="password" autocomplete="${setup?'new':'current'}-password" required
        ${setup?'minlength="12" placeholder="Не менее 12 символов"':''} maxlength="128"></label>
      ${setup?'<label class="field">Повторите пароль<input type="password" name="repeat" autocomplete="new-password" required></label>':''}
      <p class="error" role="alert"></p>
      <button class="btn primary">${icon('lock',18)}${setup?'Создать кабинет':'Войти'}</button>
    </form>
  </section>`;
}

function overview(){
  const orders=data.orders.filter(isActive),list=available();
  const totals=new Map();
  // Считаем количество упаковок, исключая отмены. Текущие остатки считаются
  // отдельно, чтобы завершение партии не меняло историю спроса.
  for(const b of data.batches){
    const val=totals.get(b.product)||{name:b.name,count:0};
    val.count+=b.reserved+b.issued;
    totals.set(b.product,val);
  }
  const popular=[...totals.values()].filter(x=>x.count).sort((a,b)=>b.count-a.count).slice(0,7);
  const demand=[...list].sort((a,b)=>b.votes-a.votes).slice(0,7);
  const metrics=[['Активные брони',orders.length,'orders'],['Доступно, шт.',total(list,'available'),'batches'],
    ['В брони, шт.',total(data.batches,'reserved'),'orders'],['Голоса за партии',total(list,'votes'),'batches']];
  return `<div class="metrics">${metrics.map(([label,value,key])=>`<button data-action="tab" data-id="${key}">
    <span>${label}</span><b>${value}</b></button>`).join('')}</div>
    <div class="analytics">
    <article class="sheet"><h3>Популярные товары</h3><p class="muted small">Брони и выдачи за всё время, шт.</p>
    ${popular.map(p=>`<div class="metric-row"><div class="row"><strong>${esc(p.name)}</strong><b>${p.count}</b></div>
      ${meter(p.count,popular[0].count)}</div>`).join('')||blank()}</article>
    <article class="sheet"><h3>Народная квота</h3><p class="muted small">Голоса и цель по открытым партиям</p>
    ${demand.map(b=>`<div class="metric-row"><div class="row"><strong>${esc(b.name)} · ${esc(b.place)}</strong>
      <b>${b.votes} / ${b.goal}</b></div>${meter(b.votes,b.goal)}</div>`).join('')||blank()}</article></div>
    <div class="row admin-heading"><h2>Последние брони</h2><button class="plain text-link" data-action="tab" data-id="orders">Все брони</button></div>
    <div class="admin-list">${data.orders.slice(0,4).map(orderRow).join('')||blank()}</div>`;
}
function orderRow(o){
  const next=nextStatus[o.status];
  const blocked=o.lines.some(l=>l.expiry<=now()||l.paused||l.arrival>now());
  const canProceed=next==='confirmed'?!o.lines.some(l=>l.expiry<=now()):!blocked;
  return `<article class="sheet order-admin">
   <div><span class="code">${esc(o.code)}</span><p class="muted small">${date(o.created,true)}</p>${tag(o.status)}</div>
   <div><strong>${esc(o.customer)}</strong><p>${esc(o.phone)}</p><b>${rub(o.total)}</b></div>
   <div>${o.lines.map(l=>`<div class="order-line">${esc(l.name)} × ${l.qty}
     <span class="sub">${badgeNumber(l.batch)} · ${esc(l.source)} · ${date(l.arrival)}</span></div>`).join('')}
     ${next&&!canProceed?'<p class="error small">Проверьте прибытие, паузу и срок партии.</p>':''}</div>
   <div class="admin-buttons">${next?`<button class="btn primary compact" data-action="status" data-id="${esc(o.code)}" data-next="${next}" ${canProceed?'':'disabled'}>${actionText[next]}</button>
     <button class="plain danger" data-action="status" data-id="${esc(o.code)}" data-next="cancelled">Отменить</button>`:''}</div>
  </article>`;
}
function batchRow(b){
  return `<article class="sheet batch-admin">
    ${itemImage(b)}<div><span class="mono muted">${badgeNumber(b.id)}</span><h3>${esc(b.name)}</h3>
      <p class="sub">${esc(b.place)} · ${esc(b.farm)}</p></div>
    <div>${badge(b)}<p class="sub">Завоз · ${date(b.arrival,true)}</p><p class="sub">Годен до ${date(b.expiry,true)}</p></div>
    <div><strong>Остаток ${b.available} / ${b.capacity}</strong>
      <p class="sub">В брони ${b.reserved} · Выдано ${b.issued}</p>
      <p class="sub">Голоса ${b.votes} / ${b.goal}</p></div>${helpers(b.id,'Паспорт')}</article>`;
}
function otherRow(v){
  const product=tab==='products',category=tab==='categories';
  const extra=product?data.categories.find(c=>c.id===v.category)?.name:category?
    'Товаров в категории · '+data.products.filter(p=>p.category===v.id).length:v.place;
  return `<article class="sheet general-admin">
    ${product?itemImage(v):`<span class="tile-img">${icon(v.icon||'shop',26)}</span>`}
    <div><h3>${esc(v.name)}</h3><span class="sub">${esc(extra)}</span></div>
    ${product?`<span><b>${rub(v.price)}</b> / ${esc(v.unit)}<small class="sub">Партий · ${data.batches.filter(b=>b.product===v.id).length}</small></span>`:''}
    <div class="inline">${helpers(v.id)}${product||category?`<button class="plain icon-btn danger" title="Удалить" aria-label="Удалить ${esc(v.name)}" data-action="delete" data-id="${v.id}">${icon('trash',19)}</button>`:''}</div>
  </article>`;
}
function drawRows(){
  const rows=data[tab].filter(v=>{
    if(tab==='orders')return (!status||v.status===status||(status==='active'&&isActive(v)))&&
      visible([v.code,v.customer,v.phone,...v.lines.map(l=>l.name)].join(' '));
    if(tab==='batches'&&v.archived)return false;
    return visible([v.name,v.place,v.farm,v.id].join(' '));
  });
  $('#records').innerHTML=rows.map(tab==='orders'?orderRow:tab==='batches'?batchRow:otherRow).join('')||blank();
}
function render(){
  $('#logout').hidden=false;
  root.innerHTML=`<div class="row admin-heading"><h1>Кабинет</h1>
    <button class="plain text-link" data-action="refresh">${icon('refresh',17)}Обновить</button></div>
    <nav class="rail" aria-label="Управление">${Object.entries(names).map(([v,label])=>
      `<button class="btn cat" data-action="tab" data-id="${v}" aria-pressed="${tab===v}">${label}</button>`).join('')}</nav>
    <div class="admin-main">${tab==='overview'?overview():`<div class="row toolbox">
      <input class="input" type="search" id="recordSearch" aria-label="Поиск" value="${esc(filter)}" placeholder="${tab==='orders'?'Код, телефон, имя или товар':'Поиск по списку'}">
      ${tab==='orders'?`<select class="input" aria-label="Статус брони" id="statusFilter">${Object.entries({'':'Все статусы',active:'Активные',...labels}).map(([s,l])=>option(s,l,status)).join('')}</select>`:
      `<button class="btn primary" data-action="edit" data-id="0">${icon('plus',18)}Добавить ${singular[tab]}</button>`}
    </div><div class="admin-list" id="records"></div>`}</div>
    <p class="muted small footnote">Время Якутска · Данные на ${date(data.now,true)}. Учебная база с демонстрационными бронями.</p>`;
  if(tab!=='overview'){
    drawRows();
    $('#recordSearch').oninput=e=>{filter=e.target.value;drawRows()};
    if($('#statusFilter'))$('#statusFilter').onchange=e=>{status=e.target.value;drawRows()};
  }
}

const field=(key,label,value='',attrs='')=>`<label class="field">${label}
  <input name="${key}" value="${esc(value)}" ${attrs} required></label>`;
const num=(key,label,value,min=1)=>field(key,label,value,`type="number" min="${min}" max="1000000"`);
const area=(key,label,value='',length=500)=>`<label class="field">${label}
  <textarea name="${key}" maxlength="${length}" required>${esc(value)}</textarea></label>`;
const select=(key,label,value,rows)=>`<label class="field">${label}
  <select name="${key}" required>${rows.map(([k,t])=>option(k,t,value)).join('')}</select></label>`;
// datetime-local не содержит смещения. Явно работаем в UTC+9 независимо от часового пояса устройства.
const localTime=ms=>new Date(ms+9*3600000).toISOString().slice(0,16);
const timestamp=s=>Date.parse(s+':00+09:00');

function batchForm(v){
  const times=[['made','Выработка',0],['departure','Отправление',1],['arrival','Прибытие в Вилюйск',3],['expiry','Годен до',72]];
  return `${select('product','Товар',v.product,data.products.map(p=>[p.id,p.name+' · '+p.unit]))}
    ${select('producer','Хозяйство и наслег',v.producer,data.producers.map(f=>[f.id,f.name+' · '+f.place]))}
    <p class="hint">Время Якутска (UTC+9). Статус и таймер рассчитываются по расписанию и остатку. При задержке измените даты или остановите продажу.</p>
    <div class="pair dates">${times.map(([k,t,h])=>field(k,t,localTime(v[k]??now()+h*3600000),'type="datetime-local"')).join('')}</div>
    ${area('storage','Условия хранения',v.storage,240)}
    <div class="pair">${num('capacity','Объём, шт.',v.capacity??20)}${num('withdrawn','Списано вне сайта',v.withdrawn??0,0)}</div>
    <span class="muted small" id="balance"></span>
    ${num('goal','Цель народной квоты, голосов',v.goal??15)}
    ${select('paused','Продажа',v.paused??0,[[0,'По расписанию'],[1,'Приостановлена']])}
    ${v.id?`<div class="inline">${badge(v)}<span class="small">Голосов · ${v.votes}</span></div>`:''}`;
}
function productForm(v){
  const image=v.image||'milk',entries=Object.entries(data.pictures);
  if(!Object.hasOwn(data.pictures,image))entries.unshift([image,'Загруженное фото']);
  return `${field('name','Название',v.name,'maxlength="90"')}
    ${select('category','Категория',v.category,data.categories.map(c=>[c.id,c.name]))}
    <div class="pair">${num('price','Цена, ₽',v.price??'')}${field('unit','Фасовка',v.unit,'placeholder="500 г" maxlength="30"')}</div>
    ${area('description','Описание и состав',v.description,700)}
    ${select('image','Иллюстрация из каталога',image,entries)}
    <label class="field">Или своя фотография (до 10 МБ)
      <input type="file" id="file" accept="image/jpeg,image/png,image/webp"></label>
    <img id="imagePreview" alt="Предпросмотр товара" src="${photoURL(image)}" width="145" height="96">
    <p class="small muted">Товар появится на витрине после создания партии.</p>`;
}
function editor(id){
  const v=id?data[tab].find(x=>x.id===id):{};
  if(tab==='batches' && (!data.products.length||!data.producers.length))return toast('Сначала создайте товар и хозяйство');
  if(tab==='products' && !data.categories.length)return toast('Сначала создайте категорию');
  const content=tab==='batches'?batchForm(v):tab==='products'?productForm(v):tab==='categories'?
    field('name','Название',v.name,'maxlength="45"')+select('icon','Значок',v.icon,data.pictograms.map(k=>[k,symbolNames[k]])):
    field('name','Название хозяйства или цеха',v.name,'maxlength="90"')+field('place','Наслег или город',v.place,'maxlength="70"')+area('about','О хозяйстве',v.about);
  show({title:(id?'Изменить ':'Добавить ')+singular[tab],body:`<form class="stack" id="edit" data-id="${id}" data-rev="${v.rev||0}">${content}<p class="error" role="alert"></p></form>`,
    foot:'<button class="btn primary full" form="edit">Сохранить</button>'});
  const form=$('#edit');
  if(tab==='batches'){
    const update=()=>{
      const count=Number(form.elements.capacity.value)-Number(form.elements.withdrawn.value)-(v.reserved||0)-(v.issued||0);
      $('#balance').textContent=`В брони ${v.reserved||0} · Выдано ${v.issued||0} · Остаток ${count} шт.`;
    };
    form.oninput=update;update();
  }
  if(tab==='products')photoInput(form);
}

// Масштабируем загруженный снимок до записи в БД. Исходный файл и его EXIF не уходят на сервер.
function photoInput(form){
  const preview=$('#imagePreview'),input=$('#file'),save=$('[form="edit"]');
  form.elements.image.onchange=e=>{preview.src=photoURL(e.target.value);input.value='';delete form.dataset.jpeg};
  input.onchange=async()=>{
    delete form.dataset.jpeg;
    preview.src=photoURL(form.elements.image.value);
    const file=input.files[0];
    if(!file)return;
    try{
      save.disabled=true;
      if(file.size>10485760||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('Выберите PNG, JPEG или WebP до 10 МБ');
      const bitmap=await createImageBitmap(file),canvas=document.createElement('canvas');
      const scale=Math.min(1,850/Math.max(bitmap.width,bitmap.height));
      canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
      const url=canvas.toDataURL('image/jpeg',.78);
      if(url.length>475000)throw Error('Файл слишком большой, выберите меньший снимок');
      preview.src=url;form.dataset.jpeg=url.split(',')[1];
    }catch(error){input.value='';toast(error.message)}
    finally{save.disabled=false}
  };
}

function explain(error,form){
  if(error.status===401 && form?.id!=='login'){
    loginForm(false);toast('Сессия истекла. Войдите снова.');return;
  }
  if(form?.isConnected && $('.error',form)){
    const target=$('.error',form);
    target.textContent=error.message;target.scrollIntoView({block:'nearest'});
  }else toast(error.message);
}
async function loadData(){
  const localRun=++run;
  const snapshot=await api('admin/data');
  if(run!==localRun)return;
  data=snapshot;syncTime(data.now);render();
}
function confirmAction(key,id,next){
  if(key==='delete'){
    const v=data[tab].find(x=>x.id===+id);
    show({title:'Удалить '+singular[tab]+'?',type:'modal',
      body:'<p>'+esc(v.name)+'</p><p class="muted">'+(tab==='products'?'Товар будет снят с витрины. История продаж сохранится.':'Удалить можно только свободную категорию.')+'</p>',
      foot:'<button class="btn destructive full" data-action="remove" data-id="'+v.id+'">Удалить</button>'});
  }else {
    const title=next==='issued'?'Выдать заказ?':next==='cancelled'?'Отменить заказ?':'Изменить статус?';
    show({title,type:'modal',body:'<div class="stack"><strong class="code">'+esc(id)+'</strong><p>'+
      (next==='issued'?'Сверьте код со слов покупателя перед передачей заказа.':next==='cancelled'?'Остатки вернутся в продажу. Отмену нельзя отозвать.':'Новый статус — «'+labels[next]+'».')+'</p></div>',
      foot:'<button class="btn full '+(next==='cancelled'?'destructive':'primary')+'" data-action="commit" data-id="'+esc(id)+'" data-next="'+next+'">'+actionText[next]+'</button>'});
  }
}
async function onClick(e){
  const button=e.target.closest('[data-action]');
  if(!button||busy)return;
  const {action,id,next}=button.dataset;
  if(['theme','close'].includes(action))return;
  busy=true;
  try{
    if(action==='logout'){
      await api('admin/logout',{});run++;filter=status='';tab='overview';loginForm(false);
    }else if(action==='refresh')await loadData();
    else if(action==='tab'){
      tab=id;filter=status='';render();
      $('.admin .cat[aria-pressed=true]').scrollIntoView({inline:'nearest',block:'nearest'});
    }else if(action==='edit')editor(+id);
    else if(action==='delete'||action==='status')confirmAction(action,id,next);
    else if(action==='remove'||action==='commit'){
      if(action==='remove')await api('admin/'+tab+'/'+id,{rev:data[tab].find(x=>x.id===+id).rev},'DELETE');
      else await api('admin/status',{code:id,status:next});
      close();await loadData();toast(action==='remove'?'Удалено':'Статус изменён');
    }
  }catch(err){explain(err)}finally{busy=false}
}
async function onSubmit(e){
  e.preventDefault();
  if(busy)return;
  busy=true;
  const form=e.target,body=Object.fromEntries(new FormData(form));
  if(e.submitter)e.submitter.disabled=true;
  try{
    if(form.id==='login'){
      const setup=form.dataset.setup==='true';
      if(setup&&body.password!==body.repeat)throw Error('Пароли не совпадают');
      delete body.repeat;
      await api('admin/'+(setup?'setup':'login'),body);await loadData();
    }else if(form.id==='edit'){
      const id=+form.dataset.id;
      for(const field of ['category','price','product','producer','capacity','withdrawn','goal','paused'])
        if(field in body)body[field]=Number(body[field]);
      for(const field of ['made','departure','arrival','expiry'])
        if(field in body)body[field]=timestamp(body[field]);
      if(form.dataset.jpeg)body.jpeg=form.dataset.jpeg;
      if(id)body.rev=Number(form.dataset.rev);
      await api('admin/'+tab+(id?'/'+id:''),body,id?'PUT':'POST');
      close();filter='';await loadData();toast(id?'Изменения сохранены':'Запись добавлена');
    }
  }catch(err){explain(err,form)}
  finally{busy=false;if(e.submitter)e.submitter.disabled=false}
}
export async function startAdmin(){
  document.addEventListener('click',onClick);
  document.addEventListener('submit',onSubmit);
  try{
    const session=await api('admin/session');
    if(session.login)await loadData();else loginForm(session.setup);
  }catch(error){
    root.innerHTML='<div class="empty"><p>'+esc(error.message)+'</p><a class="btn soft" href="/admin">Повторить</a></div>';
  }
  // Обновление не прерывает ввод, редактирование и просмотр длинных списков.
  setInterval(()=>{
    if(data&&!busy&&!panel.open&&!document.hidden&&tab==='overview'&&
      !document.activeElement?.matches('button,input,select'))loadData().catch(e=>explain(e));
  },30000);
}
