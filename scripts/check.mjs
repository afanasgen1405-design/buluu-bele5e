import {connect,dbFile} from '../server/sqlite.mjs';
const db=await connect();
console.log('SQLite',dbFile);
const check=db.get('PRAGMA integrity_check').integrity_check;
const refs=db.all('PRAGMA foreign_key_check');
console.log('Целостность',check,'Ошибок связей',refs.length);
for(const table of ['categories','producers','products','batches','orders','votes','admins']){
  console.log(table,db.get('SELECT count(*) n FROM '+table).n);
}
console.table(db.all('SELECT id,name,capacity,withdrawn,reserved,issued,available,votes FROM stock ORDER BY id'));
console.table(db.all('SELECT status,COUNT(*) n FROM orders GROUP BY status'));
if(check!=='ok'||refs.length||db.get('SELECT 1 FROM stock WHERE available<0'))process.exitCode=1;
db.close();
