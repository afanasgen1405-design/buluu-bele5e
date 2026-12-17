import {icon} from './icons.js';
export {icon};
export const $=(selector,root=document)=>root.querySelector(selector);
export const $$=(selector,root=document)=>[...root.querySelectorAll(selector)];
export const esc=value=>String(value??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
export const rub=n=>new Intl.NumberFormat('ru-RU').format(n)+'\u00a0₽';
export const labels={new:'Новый',confirmed:'Подтверждён',ready:'Готов к выдаче',issued:'Выдан',cancelled:'Отменён'};
export const option=(value,label,selected)=>`<option value="${esc(value)}" ${String(value)===String(selected)?'selected':''}>${esc(label)}</option>`;
export const date=(v,long=false)=>new Intl.DateTimeFormat('ru-RU',{
  timeZone:'Asia/Yakutsk',day:'numeric',month:'short',...(long?{year:'numeric'}:{}),hour:'2-digit',minute:'2-digit'
}).format(v).replace(' г.,',',');
export const photoURL=key=>/^[a-f0-9]{64}$/.test(key)?'/api/image/'+key:'/assets/img/'+encodeURIComponent(key)+'.webp';
export const pic=(b,priority=false)=>`<img src="${photoURL(b.image)}" width="660" height="435"
 alt="${esc(b.name)}" ${priority?'':'loading="lazy"'}>`;
export const badgeNumber=n=>'№ '+String(n).padStart(4,'0');
export const shortFarm=s=>s.replace(/^(СХППК |СППСК |КХ |Артель |Пекарня |Цех )/,'').replace(/[«»]/g,'');
let offset=0;
export const now=()=>Date.now()+offset;
export function syncTime(time){ if(time)offset=time-Date.now() }
export const states={
  fresh:['Только что привезли','leaf'],transit:['В пути из наслега','truck'],
  low:['Осталось мало','fire'],planned:['Скоро партия','clock'],
  here:['В наличии','check'],sold:['Разобрали','box'],hold:['Приостановлена','lock'],expired:['Срок истёк','clock']
};
export function phase(b,t=now()){
  if(b.expiry<=t)return 'expired';
  if(b.paused || b.archived)return 'hold';
  if(b.available<=0)return 'sold';
  if(t<b.departure)return 'planned';
  if(t<b.arrival)return 'transit';
  if(b.available<=Math.max(3,Math.floor(b.capacity*.15)))return 'low';
  return t-b.arrival<6*3600000?'fresh':'here';
}
export const canBuy=b=>b && !['hold','expired','sold'].includes(phase(b));
export function badge(b){
  const k=phase(b),[label,symbol]=states[k];
  return `<span class="badge ${k}">${icon(symbol,15)}${label}</span>`;
}
export function clock(end){
  const seconds=Math.max(0,Math.ceil((end-now())/1000));
  const parts=[Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60];
  return parts.map(n=>String(n).padStart(2,'0')).join(':');
}
export const countdown=end=>`<time data-timer="${end}">${clock(end)}</time>`;
export async function api(path,body,method=body?'POST':'GET'){
  const r=await fetch('/api/'+path,{
    method,credentials:'same-origin',cache:'no-store',
    ...(body?{headers:{'Content-Type':'application/json','X-Buluu':'1'},body:JSON.stringify(body)}:{})
  });
  const result=await r.json().catch(()=>({error:'Сервер временно недоступен'}));
  if(!r.ok||result.error)throw Object.assign(new Error(result.error||'Ошибка запроса'),{status:r.status});
  return result;
}
const panel=$('#panel'),toastElement=$('#toast');
let messageTimer;
export function toast(text){
  clearTimeout(messageTimer);
  // Уведомления остаются видимыми поверх нативного <dialog>.
  (panel.open?panel:document.body).append(toastElement);
  toastElement.textContent=text;
  toastElement.hidden=false;
  messageTimer=setTimeout(()=>toastElement.hidden=true,3200);
}
export function show({title,body,foot='',type='drawer',back=false},keep=false){
  const pos=keep?$('.panel-body',panel)?.scrollTop:0;
  const target=keep?document.activeElement?.closest('[data-action]'):null;
  const focusKey=target?[target.dataset.action,target.dataset.id]:null;
  if(panel.contains(toastElement))document.body.append(toastElement);
  panel.className=type;
  panel.innerHTML=`<div class="panel-top">${back?'<button class="plain icon-btn" data-action="back" aria-label="Назад">'+icon('back')+'</button>':''}
    <h2 id="panelTitle">${esc(title)}</h2>
    <button class="plain icon-btn" data-action="close" aria-label="Закрыть" autofocus>${icon('close',24)}</button></div>
    <div class="panel-body">${body}</div>${foot?'<div class="panel-foot">'+foot+'</div>':''}`;
  if(!panel.open)panel.showModal();
  const focus=focusKey && $$('[data-action]',panel).find(b=>b.dataset.action===focusKey[0]&&b.dataset.id===focusKey[1]);
  (focus||$('[autofocus]',panel)).focus({preventScroll:true});
  $('.panel-body',panel).scrollTop=pos||0;
}
export function close(){panel.close()}
export function setTheme(theme){
  document.documentElement.dataset.theme=theme;
  const button=$('[data-action="theme"]');
  button.innerHTML=icon(theme==='dark'?'sun':'moon');
  button.setAttribute('aria-label',theme==='dark'?'Включить светлую тему':'Включить тёмную тему');
  try{localStorage.setItem('buluu-theme',theme)}catch{}
}
export function initUI(){
  $$('[data-icon]').forEach(i=>i.outerHTML=icon(i.dataset.icon,i.dataset.icon==='down'?16:21));
  setTheme(document.documentElement.dataset.theme);
  panel.addEventListener('click',e=>{
    if(e.target===panel) {
      const r=panel.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();
    }
  });
  panel.addEventListener('close',()=>{if(!panel.open && panel.contains(toastElement))document.body.append(toastElement)});
  document.addEventListener('click',async e=>{
    const action=e.target.closest('[data-action]')?.dataset.action;
    if(action==='close')close();
    if(action==='theme'){
      const theme=document.documentElement.dataset.theme==='dark'?'light':'dark';
      setTheme(theme);
      try{await api('theme',{theme})}catch{toast('Тема сохранена только на устройстве')}
    }
  });
}
