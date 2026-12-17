import { check, changed, encode, hex, token, hash } from './common.mjs';

// 6 последовательных раундов PBKDF2 по 100 000 для совместимости с Web Crypto
// в обоих окружениях. В БД остаются только соль и производная ключа.
export async function passwordDigest(password,salt){
  let bytes=encode(password);
  for(let i=0;i<6;i++) {
    const key=await crypto.subtle.importKey('raw',bytes,'PBKDF2',false,['deriveBits']);
    bytes=await crypto.subtle.deriveBits({name:'PBKDF2',salt:encode(salt+'-'+i),
      iterations:100000,hash:'SHA-256'},key,256);
  }
  return hex(bytes);
}
function equal(a,b){
  let diff=a.length^b.length;
  for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);
  return diff===0;
}
export async function limit(db,scope,now,max,ms){
  await db.run('DELETE FROM attempts WHERE ts<?',now-3600000);
  const added=await db.run(`INSERT INTO attempts(scope,ts) SELECT ?,?
    WHERE (SELECT COUNT(*) FROM attempts WHERE scope=? AND ts>?)<?`,scope,now,scope,now-ms,max);
  check(added,'Слишком много попыток. Попробуйте позже.',429);
}
export async function session(db,cookies,owner,now){
  if(!cookies.bm_admin)return null;
  const digest=await hash(cookies.bm_admin);
  return db.get(`SELECT a.login,a.role FROM sessions s JOIN admins a ON s.login=a.login
    WHERE s.hash=? AND s.expires>? AND a.owner=? AND a.role='admin'`,digest,now,owner);
}

export async function login(ctx,setup){
  const {db,now,body,owner,setCookie,allowSetup}=ctx;
  const current=await db.get('SELECT * FROM admins WHERE login=?','admin');
  if(setup) {
    check(!current,'Администратор уже создан',409);
    check(allowSetup,'Настройка разрешена только владельцу',403);
  }
  check(typeof body.password==='string' && body.password.length<=128,'Проверьте пароль');
  if(setup) check(body.password.trim().length>=12,'Пароль должен содержать минимум 12 символов');
  await limit(db,'login',now,10,10*60000);
  const salt=current?.salt || token(16);
  const digest=await passwordDigest(body.password,salt);
  check(body.login==='admin' && (setup || (current && current.owner===owner && equal(current.digest,digest))),
    'Неверный логин или пароль',401);
  if(setup)changed(await db.run(`INSERT OR IGNORE INTO admins(login,salt,digest,owner)
      VALUES ('admin',?,?,?)`,salt,digest,owner),'Администратор уже создан');
  const value=token(), ttl=8*3600;
  const results=await db.batch([
    ['DELETE FROM sessions WHERE expires<=?',now],
    ["DELETE FROM attempts WHERE scope='login'"],
    [`INSERT INTO sessions(hash,login,expires) SELECT ?,login,? FROM admins
      WHERE login='admin' AND digest=? AND owner=?`,await hash(value),now+ttl*1000,digest,owner]
  ]);
  changed(results[2],'Данные входа изменены');
  setCookie('bm_admin',value,ttl);
  return {login:'admin'};
}
