// Точка входа закрытой веб-версии. Хостинг даёт Worker привязку DB.
// При сборке статические файлы попадают в ASSETS в том же модуле.
import {api,headers} from './api.mjs';
import {seed} from '../db/seed.mjs';
function remote(db){
  const stmt=(sql,args)=>args.length?db.prepare(sql).bind(...args):db.prepare(sql);
  return {
    get:(sql,...args)=>stmt(sql,args).first(),
    all:async(sql,...args)=>(await stmt(sql,args).all()).results,
    run:async(sql,...args)=>(await stmt(sql,args).run()).meta.changes,
    batch:async jobs=>(await db.batch(jobs.map(([sql,...args])=>stmt(sql,args)))).map(row=>row.meta.changes)
  };
}
let ready;
export default {
  async fetch(request,env){
    const path=new URL(request.url).pathname;
    if(path.startsWith('/api/')){
      const db=remote(env.DB);
      try{
        // Начальное заполнение только после применения миграции платформой.
        ready??=seed(db);
        await ready;
      }catch(err){
        ready=null;console.error('Не удалось заполнить D1',err.message);
        return Response.json({error:'База данных недоступна. Повторите попытку.'},{status:503});
      }
      return api(request,db,{secure:true,hosted:true,identity:request.headers.get('oai-authenticated-user-id')});
    }
    const key=path==='/'?'/index.html':['/admin','/admin/'].includes(path)?'/admin.html':path;
    const asset=ASSETS[key];
    if(!asset||!['GET','HEAD'].includes(request.method))return new Response('Не найдено',{status:404});
    const [type,raw]=asset;
    return new Response(request.method==='HEAD'?null:Uint8Array.from(atob(raw),c=>c.charCodeAt(0)),{headers:{
      ...headers,'Content-Type':type,'Cache-Control':key.startsWith('/assets/')?'public,max-age=86400':'no-cache'
    }});
  }
};
