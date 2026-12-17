// Локальному серверу сборка не требуется. Этот шаг собирает автономный ES-модуль для D1.
import {readFileSync,readdirSync,mkdirSync,writeFileSync} from 'node:fs';
import {extname} from 'node:path';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const text=path=>readFileSync(path,'utf8');
if(text('db/schema.sql')!==text('drizzle/0000_market.sql'))throw Error('Проверьте соответствие миграции и схемы');
const assets={};
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.woff2':'font/woff2','.webp':'image/webp','.svg':'image/svg+xml'};
for(const f of readdirSync('public',{recursive:true,withFileTypes:true})){
  if(!f.isFile())continue;
  const name=f.parentPath.replaceAll('\\','/')+'/'+f.name;
  const key=name.slice('public'.length);
  if(!types[extname(name)])throw Error('Неизвестный тип файла '+name);
  assets[key]=[types[extname(name)],readFileSync(name).toString('base64')];
}
const modules=['db/seed','server/common','server/auth','server/shop','server/admin','server/api','server/worker'];
const source=modules.map(m=>text(m+'.mjs').replace(/^import .*;$/gm,'').replace(/^export (?!default)/gm,'')).join('\n');
mkdirSync('dist/server',{recursive:true});
writeFileSync('dist/server/index.js',source+'\nconst ASSETS='+JSON.stringify(assets)+';\n');
console.log('Готово · '+Object.keys(assets).length+' ресурсов');
