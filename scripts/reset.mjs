// Локальное восстановление с доступом к серверу. Существующие сеансы отзываются.
import {connect} from '../server/sqlite.mjs';
import {token} from '../server/common.mjs';
import {passwordDigest} from '../server/auth.mjs';
const db=await connect(), password=token(12),salt=token(16);
await db.batch([['DELETE FROM sessions'],['DELETE FROM attempts'],['DELETE FROM admins'],
  ["INSERT INTO admins(login,salt,digest,owner) VALUES ('admin',?,?,'local')",salt,await passwordDigest(password,salt)]]);
console.log('Локальный администратор admin. Сохраните новый пароль в менеджере паролей.\n'+password);
db.close();
