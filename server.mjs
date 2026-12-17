// Запуск: node server.mjs 8787. Сторонние модули не нужны.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname} from 'node:path';
import {connect,dbFile} from './server/sqlite.mjs';
import {api,headers} from './server/api.mjs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8',
  '.js':'text/javascript; charset=utf-8','.woff2':'font/woff2','.webp':'image/webp','.svg':'image/svg+xml'};
const root=new URL('./public/',import.meta.url);

export function createApp(db,{preview=false}={}){
  return createServer(async(req,res)=>{
    try{
      const path=new URL(req.url,'http://localhost').pathname;
      if(path.startsWith('/api/')){
        const chunks=[];
        let size=0;
        for await(const chunk of req){
          size+=chunk.length;
          if(size>524288){res.writeHead(413,{'Content-Type':'application/json'});res.end('{"error":"Слишком большой запрос"}');return}
          chunks.push(chunk);
        }
        // В рабочем режиме доступен только локальный интерфейс. Не доверяем
        // переданным клиентом заголовкам идентификации или адресу прокси.
        if(!preview && !/^(?:127\.0\.0\.1|localhost)(?::[0-9]+)?$/i.test(req.headers.host||'')){
          res.writeHead(403);res.end();return;
        }
        const request=new Request('http://localhost'+path,{method:req.method,headers:req.headers,
          body:['GET','HEAD'].includes(req.method)?undefined:Buffer.concat(chunks)});
        const result=await api(request,db);
        const h=Object.fromEntries(result.headers);
        if(h['set-cookie'])h['set-cookie']=result.headers.getSetCookie();
        res.writeHead(result.status,h);
        res.end(await result.text());
        return;
      }
      const file=path==='/'?'index.html':['/admin','/admin/'].includes(path)?'admin.html':path.slice(1);
      const type=mime[extname(file)];
      // Отдаём только файлы из public. В пути запрещены '..', кодировки и абсолютные URL.
      if(!type || !/^[a-zA-Z0-9_/-]+\.[a-z0-9]+$/.test(file) || file.startsWith('/') ||
        !['HEAD','GET'].includes(req.method)){res.writeHead(404);res.end();return}
      const content=await readFile(new URL(file,root));
      res.writeHead(200,{...headers,'Content-Type':type,
        'Cache-Control':file.startsWith('assets/')?'public, max-age=86400':'no-cache'});
      res.end(req.method==='HEAD'?undefined:content);
    }catch(e){
      if(!res.headersSent)res.writeHead(e.code==='ENOENT'?404:400);
      res.end();
    }
  });
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const args=process.argv.slice(2);
  const preview=args.includes('--preview') && process.env.SITES_MANAGED_LINUX_CONTAINER==='1';
  const port=Number(args.includes('--port')?args[args.indexOf('--port')+1]:
    args.find(x=>/^\d+$/.test(x))||process.env.PORT||8787);
  const db=await connect();
  const app=createApp(db,{preview});
  app.listen(port,preview?'0.0.0.0':'127.0.0.1',()=>{
    console.log(`Бүлүү Бэлэҕэ · http://127.0.0.1:${port} · /admin\nSQLite · ${dbFile}`);
  });
  for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>app.close(()=>db.close()));
}
