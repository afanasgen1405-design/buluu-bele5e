import {check,hash,token,Problem,number} from './common.mjs';
import {session,login} from './auth.mjs';
import {catalog,updateShop,orders,checkout,lookup,changeStatus} from './shop.mjs';
import {dashboard,edit} from './admin.mjs';

export const headers={
  'X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'same-origin',
  'Content-Security-Policy':"default-src 'self'; base-uri 'none'; script-src 'self'; style-src 'self'; object-src 'none'; form-action 'self'; img-src 'self' data:"
};
async function route(ctx,path,method){
  const {db,now,cookies,owner,setCookie,visitor}=ctx;
  const key=method+' '+path;
  if(key==='GET /api/shop')return catalog(ctx);
  if(key==='GET /api/orders')return orders(db,'visitor',visitor);
  if(key==='POST /api/orders')return checkout(ctx);
  if(key==='POST /api/lookup')return lookup(ctx);
  if(key==='POST /api/cancel')return changeStatus(ctx);
  if(method==='POST' && /^\/api\/(cart|vote|favorite|theme)$/.test(path))
    return updateShop(ctx,path.slice(5));
  if(path.startsWith('/api/admin/')){
    if(key==='POST /api/admin/login' || key==='POST /api/admin/setup')return login(ctx,path.endsWith('/setup'));
    const user=await session(db,cookies,owner,now);
    if(key==='GET /api/admin/session'){
      const initialized=!!await db.get('SELECT login FROM admins');
      return {login:user?.login,setup:!initialized && ctx.allowSetup};
    }
    check(user?.role==='admin','Войдите в кабинет администратора',401);
    if(key==='POST /api/admin/logout'){
      await db.run('DELETE FROM sessions WHERE hash=?',await hash(cookies.bm_admin));
      setCookie('bm_admin','',0);
      return {ok:true};
    }
    if(key==='GET /api/admin/data')return dashboard(ctx);
    if(key==='POST /api/admin/status')return changeStatus(ctx,true);
    const match=path.match(/^\/api\/admin\/(categories|products|producers|batches)(?:\/([1-9]\d*))?$/);
    if(match)return edit(ctx,match[1],match[2]?number(Number(match[2])):0,method);
  }
  throw new Problem(404,'Маршрут не найден');
}

// Обработчик использует Web Request/Response и не зависит от транспорта.
export async function api(request,db,environment={}){
  const now=environment.now??Date.now();
  const responseHeaders=new Headers({...headers,'Cache-Control':'private, no-store'});
  const send=(data,status=200)=>Response.json(data,{headers:responseHeaders,status});
  try {
    const url=new URL(request.url),method=request.method;
    if(method==='GET' && /^\/api\/image\/[a-f0-9]{64}$/.test(url.pathname)){
      const photo=await db.get('SELECT jpeg FROM photos WHERE id=?',url.pathname.split('/').pop());
      check(photo,'Нет фотографии',404);
      const bytes=Uint8Array.from(atob(photo.jpeg),x=>x.charCodeAt(0));
      return new Response(bytes,{headers:{...headers,'Content-Type':'image/jpeg','Cache-Control':'public,max-age=86400'}});
    }
    const cookies=Object.fromEntries((request.headers.get('cookie')||'').split(/;\s*/)
      .map(pair=>pair.split('=').slice(0,2)));
    const setCookie=(name,value,age)=>{
      const secure=environment.secure || url.protocol==='https:';
      responseHeaders.append('Set-Cookie',`${name}=${value}; Max-Age=${age}; Path=/api; HttpOnly; SameSite=Strict${secure?'; Secure':''}`);
    };
    let body={};
    if(method!=='GET'){
      // Собственный заголовок, отсутствие CORS и запрет cross-site форм.
      check(request.headers.get('x-buluu')==='1' &&
        request.headers.get('content-type')?.split(';')[0]==='application/json' &&
        !['cross-site','same-site'].includes(request.headers.get('sec-fetch-site')),
      'Запросите операцию с этой страницы',403);
      const maxBody=url.pathname.startsWith('/api/admin/products')?524288:65536;
      check(Number(request.headers.get('content-length')||0)<=maxBody,'Слишком большой запрос',413);
      const raw=await request.text();
      check(raw.length<=maxBody,'Слишком большой запрос',413);
      try {body=JSON.parse(raw)}catch{throw new Problem(400,'Некорректный JSON')}
      check(body && typeof body==='object' && !Array.isArray(body));
    }
    // Локально — анонимная cookie. В закрытой версии — доверенный ID от платформы.
    const hosted=!!environment.hosted;
    const owner=hosted && environment.identity?await hash('owner|'+environment.identity):'local';
    if(hosted && url.pathname.startsWith('/api/admin/'))check(environment.identity,'Нужен вход владельца сайта',403);
    let visitor;
    if(hosted && environment.identity)visitor=await hash('buyer|'+environment.identity);
    else {
      const known=/^[0-9a-f]{64}$/.test(cookies.bm_user||'');
      const value=known?cookies.bm_user:token();
      if(!known)setCookie('bm_user',value,31536000);
      visitor=await hash('guest|'+value);
    }
    if(!url.pathname.startsWith('/api/admin/') &&
      !await db.get('SELECT 1 FROM visitors WHERE id=?',visitor)){
      await db.run('INSERT OR IGNORE INTO visitors(id,seen) VALUES (?,?)',visitor,now);
    }
    const ctx={db,now,body,cookies,setCookie,visitor,owner,
      allowSetup:hosted?!!environment.identity:environment.allowSetup!==false};
    return send(await route(ctx,url.pathname,method));
  }catch(e){
    if(e instanceof Problem)return send({error:e.message},e.status);
    if(/constraint failed|SQLITE_CONSTRAINT/i.test(e.message))
      return send({error:'Дублирующаяся запись или неверная связь. Проверьте поля и обновите список.'},409);
    console.error('Ошибка запроса',e.message);
    return send({error:'Сервер не смог обработать запрос. Повторите попытку.'},500);
  }
}
