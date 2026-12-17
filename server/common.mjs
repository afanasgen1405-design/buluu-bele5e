// Ошибки с ожидаемым статусом можно безопасно показать клиенту.
export class Problem extends Error {
  constructor(status,message){ super(message); this.status=status }
}
export function check(value,message='Проверьте заполнение полей',status=400){
  if(!value) throw new Problem(status,message);
}
export function str(raw,max=100,min=1){
  check(typeof raw==='string' && raw.trim().length>=min && raw.trim().length<=max &&
    !/[\u0000-\u0008\u000b-\u001f]/u.test(raw),'Проверьте длину и формат текста');
  return raw.trim();
}
export function number(value,min=1,max=2147483647){
  check(Number.isSafeInteger(value) && value>=min && value<=max,'Число вне допустимого диапазона');
  return value;
}
export function changed(n,msg='Данные изменились. Обновите страницу и повторите действие.'){
  check(n===1,msg,409);
}
export const hex = bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
export const token = (size=32)=>hex(crypto.getRandomValues(new Uint8Array(size)));
export const encode=s=>new TextEncoder().encode(s);
export const hash=async s=>hex(await crypto.subtle.digest('SHA-256',encode(s)));
export const ACTIVE="('new','confirmed','ready')";
export const transitions={new:['confirmed','cancelled'],confirmed:['ready','cancelled'],ready:['issued','cancelled'],issued:[],cancelled:[]};
export const pickup='Вилюйск · павильон «Бүлүү»';
