import {$,$$,api,close,show,initUI,toast,setTheme,syncTime,now,icon,clock,countdown,rub,esc,option,phase,states} from './ui.js';
import * as view from './views.js';

initUI();
if(document.body.dataset.page==='admin'){
  const {startAdmin}=await import('./admin.js');
  await startAdmin();
}else startShop();

function startShop(){
  // Состояние витрины получаем с сервера. Локально остаются только фильтры,
  // открытые панели и неотправленное содержимое формы.
  const defaults={query:'',place:'',category:0,status:'',farm:'',min:'',max:'',sort:'default'};
  const f={...defaults}, panel=$('#panel'), goods=$('#goods');
  let s,stack=[],saving=false,revision=0,nonce='',waiting=false,phases='',lastRefresh=0;
  const screen=()=>stack.at(-1);
  const closeAll=()=>{stack=[];close()};
  const signature=()=>s.batches.map(b=>phase(b)+Number(b.arrival<=now())).join('|');
  const hasFilters=()=>Object.keys(defaults).some(k=>defaults[k]!==f[k]);
  panel.addEventListener('close',()=>{if(!panel.open)stack=[]});

  // Сравниваем данные перед перерисовкой. Фоновая синхронизация не сбрасывает
  // фокус, прокрутку категорий или ввод в незавершённых формах.
  function setData(result,initial=false){
    const same=s && ['batches','categories','favorites','cart','votes'].every(k=>JSON.stringify(s[k])===JSON.stringify(result[k]));
    s=result;
    syncTime(s.now);
    lastRefresh=Date.now();
    if(initial && s.theme)setTheme(s.theme);
    if(!same||phases!==signature()||initial){
      render();
      if(['pass','quota','arrivals','cart','favorites'].includes(screen()?.key))drawPanel(true);
    }
    $('#connection').hidden=true;
  }
  async function refresh(initial=false){
    // Статус выдачи меняется и в открытой панели. Не трогаем незавершённый поиск.
    if(!waiting && !saving && screen()?.key==='orders' && !$('.lookup[open]',panel)){
      const current=screen();
      waiting=true;
      try{
        const orders=await api('orders');
        if(current===screen() && !$('.lookup[open]',panel) &&
          JSON.stringify(orders)!==JSON.stringify(current.payload)){
          current.payload=orders;drawPanel(true);
        }
      }catch{toast('Не удалось обновить статусы броней')}
      finally{waiting=false}
      return;
    }
    if(waiting||saving||(!initial&&['checkout','orders','found','receipt','confirm'].includes(screen()?.key)))return;
    waiting=true;
    const rev=revision;
    try{
      const data=await api('shop');
      if(rev===revision && screen()?.key!=='checkout')setData(data,initial);
    }catch(error){
      if(!s)goods.innerHTML=view.empty('Не удалось загрузить каталог. Проверьте соединение.','Повторить','retry');
      else {$('#connection').hidden=false;$('#connection').textContent='Нет связи с сервером. Повторяем подключение…'}
    }finally{waiting=false;goods.setAttribute('aria-busy','false')}
  }
  function matches(b){
    const words=f.query.toLowerCase().trim().split(/\s+/);
    const hay=[b.name,b.place,b.farm,b.description,s.categories.find(c=>c.id===b.category)?.name].join(' ').toLowerCase();
    return (!f.category||b.category===f.category) && (!f.place||b.place===f.place)
      &&(!f.status||(f.status==='available'?b.arrival<=now()&&b.available>0:phase(b)===f.status))
      &&(!f.farm||b.farm===f.farm)&&(!f.min||+f.min<=b.price)&&(!f.max||+f.max>=b.price)
      && words.every(word=>hay.includes(word));
  }
  function drawGoods(){
    const items=view.live(s).filter(matches);
    const by={cheaper:(a,b)=>a.price-b.price,expensive:(a,b)=>b.price-a.price,
      popular:(a,b)=>b.votes-a.votes,fresh:(a,b)=>Math.min(now(),b.made)-Math.min(now(),a.made)};
    if(by[f.sort])items.sort(by[f.sort]);
    $('#total').textContent=items.length;
    const target=document.activeElement?.closest('[data-action]');
    const key=goods.contains(target)?target?.dataset:null;
    goods.innerHTML=items.map((b,i)=>view.card(s,b,i)).join('')||
      (hasFilters()?view.empty('По этим условиям ничего нет','Сбросить фильтры','reset'):
      '<div class="empty">Сейчас нет открытых партий. Загляните позже.</div>');
    if(key)$$('[data-action]',goods).find(t=>t.dataset.action===key.action&&t.dataset.id===key.id)?.focus({preventScroll:true});
    const chips={query:f.query?'Поиск · '+f.query:'',farm:f.farm,min:f.min?'От '+f.min+' ₽':'',
      max:f.max?'До '+f.max+' ₽':'',status:f.status==='available'?'Уже в Вилюйске':states[f.status]?.[0]};
    $('.filters').classList.toggle('selected',!!(f.status||f.farm||f.min||f.max||f.sort!=='default'));
    $('#chips').innerHTML=Object.entries(chips).filter(([,v])=>v).map(([k,v])=>
      `<button class="plain" data-action="clear" data-id="${k}">${esc(v)}${icon('close',15)}</button>`).join('');
  }
  function render(){
    phases=signature();
    const available=view.live(s);
    const places=[...new Set(available.map(b=>b.place))].sort((a,b)=>a.localeCompare(b,'ru'));
    if(!places.includes(f.place))f.place='';
    $('#place').innerHTML=option('','Все наслеги',f.place)+places.map(p=>option(p,p,f.place)).join('');
    $('#sort').value=f.sort;
    const cats=[{id:0,name:'Все товары',icon:'grid'},...s.categories.filter(c=>available.some(b=>b.category===c.id))];
    if(!cats.some(c=>c.id===f.category))f.category=0;
    const html=cats.map(c=>`<button class="btn cat" data-action="category" data-id="${c.id}" aria-pressed="${f.category===c.id}">${icon(c.icon,20)}${esc(c.name)}</button>`).join('');
    if($('#categories').innerHTML!==html)$('#categories').innerHTML=html;
    const next=available.filter(b=>b.arrival>now()&&b.available>0).sort((a,b)=>a.arrival-b.arrival)[0];
    $('#nearest').hidden=!next;
    $('#nearest').innerHTML=next?`<span class="dot"></span>Завоз через ${countdown(next.arrival)}`:'';
    const count=s.cart.reduce((n,l)=>n+l.qty,0);
    $('#cartText').textContent=count?rub(view.total(s)):'Корзина';
    $('#cartCount').textContent=count;
    $('#cartCount').hidden=!count;
    $('#favMark').hidden=!s.favorites.some(id=>available.some(b=>b.product===id));
    drawGoods();
  }
  function drawPanel(keep=false){
    const state=screen();
    if(!state)return closeAll();
    const {key,payload:p}=state;
    let page;
    switch(key){
      case 'pickup':page=view.pickupPanel(s);break;
      case 'pass':page=view.passport(s,view.byID(s,p));break;
      case 'cart':page=view.basket(s);break;
      case 'checkout':page=view.checkout(s);break;
      case 'arrivals':case 'quota':page=view.conveyor(s,key==='quota');break;
      case 'filters':page=view.filters(s,f);break;
      case 'favorites':{
        const list=view.live(s).filter(b=>s.favorites.includes(b.product));
        page={title:'Избранное',body:list.length?`<div class="grid saved">${list.map((b,i)=>view.card(s,b,i)).join('')}</div>`:
          view.empty('Нажмите на сердце у товара, чтобы сохранить его здесь.')};
        break;
      }
      case 'orders':page=view.bookings(p);break;
      case 'found':page={title:'Бронь найдена',body:view.orderContent(p,false)};break;
      case 'confirm':page={title:'Отменить бронь?',type:'modal',
        body:`<p>Товары из брони ${esc(p)} вернутся в продажу.</p>`,
        foot:`<div class="pair"><button class="btn outline" data-action="back">Оставить</button>
        <button class="btn destructive" data-action="cancel" data-id="${esc(p)}">Отменить бронь</button></div>`};break;
      case 'receipt':page={title:'Бронь оформлена',body:`<div class="success">${icon('check',34)}
        <h3>Сохраните код выдачи</h3><button class="plain code" data-action="copy" data-id="${esc(p.code)}">${esc(p.code)} ${icon('copy')}</button>
        <p>Проверяйте статус в разделе «Мои брони».</p></div>${view.orderContent(p,false,true)}`,
        foot:'<button class="btn primary full" data-action="orders">Мои брони</button>'};break;
    }
    show({...page,back:stack.length>1},keep);
  }
  function open(key,payload,reset=false){
    if(reset)stack=[];
    if(key==='pass'&&screen()?.key==='pass')stack.pop();
    stack.push({key,payload});
    drawPanel();
  }
  async function mutate(path,data){
    revision++;
    const result=await api(path,data);
    setData(result);
  }
  async function handle(action,id,button){
    const n=Number(id);
    switch(action){
      case 'category':
        f.category=n;
        $$('.cat').forEach(el=>el.setAttribute('aria-pressed',el===button));
        drawGoods();break;
      case 'reset':Object.assign(f,defaults);$('#search').value='';closeAll();render();break;
      case 'clear':f[id]=defaults[id];$('#search').value=f.query;drawGoods();break;
      case 'back':stack.pop();drawPanel();break;
      case 'pickup':case 'arrivals':case 'quota':case 'cart':case 'filters':case 'favorites':open(action);break;
      case 'pass':open(action,n);break;
      case 'favorite':await mutate('favorite',{id:n,on:!s.favorites.includes(n)});break;
      case 'vote':{
        const on=!s.votes.includes(n);
        await mutate('vote',{id:n,on});
        toast(on?'Голос учтён. Для брони добавьте товар в корзину.':'Голос отозван');
        break;
      }
      case 'more':case 'less':case 'remove':case 'quick':{
        const qty=view.quantity(s,n);
        if(action!=='quick'||!qty){
          const next=action==='remove'?0:qty+(action==='less'?-1:1);
          await mutate('cart',{id:n,qty:next});
        }
        if(action==='quick')open('cart',null,true);
        break;
      }
      case 'checkout':nonce=crypto.randomUUID();open('checkout');break;
      case 'orders':open('orders',await api('orders'),true);break;
      case 'ask-cancel':open('confirm',id);break;
      case 'cancel':await api('cancel',{code:id});open('orders',await api('orders'),true);
        setData(await api('shop'));toast('Бронь отменена');break;
      case 'copy':try{await navigator.clipboard.writeText(id);toast('Код скопирован')}
        catch{toast('Ваш код — '+id)}break;
    }
  }
  document.addEventListener('click',async e=>{
    const button=e.target.closest('[data-action]');
    if(!button)return;
    const {action,id}=button.dataset;
    if(action==='retry')return refresh(true);
    if(!s||saving||['theme','close'].includes(action))return;
    saving=true;
    try{await handle(action,id,button)}
    catch(err){toast(err.message);if(err.status===409)setData(await api('shop').catch(()=>s))}
    finally{saving=false}
  });
  document.addEventListener('submit',async e=>{
    e.preventDefault();
    if(saving||!s)return;
    const form=e.target,data=Object.fromEntries(new FormData(form));
    const submit=e.submitter;
    if(submit)submit.disabled=true;
    saving=true;revision++;
    try{
      if(form.id==='apply'){
        if(data.min&&data.max&&+data.min>+data.max)throw Error('Минимальная цена выше максимальной');
        Object.assign(f,data);closeAll();render();
      }else if(form.id==='book'){
        const lines=s.cart.map(({batch:id,qty})=>{
          const {price,rev,product_rev,farm_rev}=view.byID(s,id);
          return {id,qty,price,rev,product_rev,farm_rev};
        });
        const order=await api('orders',{...data,nonce,lines});
        s.cart=[];render();open('receipt',order,true);
        setData(await api('shop'));
      }else if(form.id==='lookup')open('found',await api('lookup',data));
    }catch(err){
      if(err.status===409 && form.id==='book'){
        open('cart',null,true);setData(await api('shop').catch(()=>s));toast(err.message);
      }else if(form.isConnected)$('.error',form).textContent=err.message;
      else toast(err.message);
    }finally{saving=false;if(submit)submit.disabled=false}
  });
  $('#search').addEventListener('input',e=>{f.query=e.target.value;if(s)drawGoods()});
  $('#search').addEventListener('keydown',e=>{if(e.key==='Enter'){$('#catalog').scrollIntoView();e.target.blur()}});
  document.addEventListener('keydown',e=>{
    if(e.key==='/'&&!panel.open&&!e.ctrlKey&&!e.metaKey&&document.activeElement!==$('#search')){
      e.preventDefault();$('#search').focus();
    }
  });
  for(const key of ['place','sort'])$('#'+key).onchange=e=>{f[key]=e.target.value;if(s)drawGoods()};
  setInterval(()=>{
    if(!s||document.hidden)return;
    $$('[data-timer]').forEach(t=>t.textContent=clock(+t.dataset.timer));
    if(phases!==signature()&&!saving){
      render();
      if(['quota','arrivals','pass','cart','favorites'].includes(screen()?.key))drawPanel(true);
    }
    if(Date.now()-lastRefresh>20000){lastRefresh=Date.now();refresh()}
  },1000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
  window.addEventListener('online',()=>refresh(!s));
  refresh(true);
}
