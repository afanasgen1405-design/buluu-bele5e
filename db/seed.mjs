// Начальные данные для проверки. Источники и границы достоверности описаны в README.
// Даты привязаны к первому запуску. Перезапуск сервера не меняет партии покупателя.
export const categories = [
  ['Молочное','milk'], ['Мясо','meat'], ['Рыба','fish'], ['Выпечка','bread'],
  ['Ягоды','berry'], ['Напитки','cup'], ['Полуфабрикаты','box']
];
export const farms = [
  ['СХППК «Сыа Булуу»','Вилюйск','Переработка молока, сливочное масло и мясные консервы.'],
  ['СППСК «Туйгун-Ас»','Лекечен','Семейное хозяйство. Молочная и мясная продукция под маркой «Тууйас».'],
  ['Пекарня «Сүүрдээх»','Вилюйск','Небольшая городская пекарня. Ставит тесто с вечера и печёт хлеб к утренней выдаче.'],
  ['Артель «Тайга»','Хампа','Сезонный сбор лесных ягод и заготовка морсов.'],
  ['Артель «Балык»','Кюлятцы','Рыба из бассейна Вилюя. Заморозка и фасовка по весу.'],
  ['Цех «Алаас»','Чинэкэ','Ручная лепка и мелкосерийное производство полуфабрикатов.'],
  ['КХ «Хоту»','Сыдыбыл','Семейная ферма, молоко и традиционные напитки.']
];
// Изображение, категория, название, единица, цена, описание.
export const goods = [
  ['milk',1,'Молоко цельное','1 л',160,'Пастеризованное коровье молоко. Вкус утреннего надоя, мягкий сливочный оттенок.'],
  ['beef',2,'Говядина фермерская','1 кг',890,'Мякоть без кости для жаркого, стейков или тушения. Порционная нарезка.'],
  ['bread',4,'Хлеб на закваске','650 г',180,'Пшенично-ржаной хлеб с хрустящей корочкой. Мука, вода, ржаная закваска и соль.'],
  ['berry',5,'Брусника лесная','500 г',360,'Отборная брусника, замороженная россыпью. Без сахара. Для соусов, выпечки и морса.'],
  ['curd',1,'Творог домашний','500 г',260,'Зернистый творог из коровьего молока на закваске. Жирность 9 %.'],
  ['fish',3,'Чир вилюйский','1 кг',1250,'Целая рыба, свежемороженая. Вес одной упаковки около килограмма.'],
  ['butter',1,'Масло сливочное','200 г',290,'Сладкосливочное масло из пастеризованных сливок. Жирность 82,5 %.'],
  ['mors',6,'Морс из брусники','1 л',240,'Вода, сок лесной брусники и немного сахара. Возможен естественный осадок.'],
  ['cream',1,'Сметана 20 %','400 г',295,'Густая сметана из нормализованных сливок с молочнокислой закваской.'],
  ['pelmeni',7,'Пельмени с говядиной','800 г',560,'Ручная лепка. В составе говядина, лук, пшеничная мука, яйцо, соль и перец.'],
  ['cakes',4,'Сырники из творога','6 шт.',380,'Свежие сырники с золотистой корочкой. Творог, яйцо, пшеничная мука и сахар.'],
  ['blueberry',5,'Голубика таёжная','300 г',420,'Лесная голубика быстрой заморозки, перебрана вручную.'],
  ['cheese',1,'Сыр домашний','350 г',510,'Молодой мягкий сыр из коровьего молока. Нежная текстура, лёгкий солоноватый вкус.'],
  ['stew',2,'Говядина тушёная','325 г',330,'Мясные консервы из говядины с лавровым листом и чёрным перцем.'],
  ['jam',5,'Варенье из брусники','350 г',390,'Брусника и сахар. Целые ягоды в густом сиропе, небольшая варка.'],
  ['drink',6,'Быырпах','500 мл',170,'Традиционный якутский кисломолочный напиток на закваске. Подавать охлаждённым.']
];
export const pictures = Object.fromEntries(goods.map(([key,,name])=>[key,name]));
export const pictograms = ['grid',...categories.map(c=>c[1]),'leaf','shop','jar','wheat'];
const chilled='В холодильнике при +2…+6 °C', frozen='В замороженном виде при −18 °C', dry='В сухом месте без прямого солнца';
// Товар, производитель, прибытие (минут от запуска), объём, срок от изготовления
// в часах, режим хранения, число голосов, цель, выведено из оборота вне сайта.
const batches = [
  [1,1,-22,28,96,chilled,12,20,2], [2,2,106,20,120,'В охлаждённом виде при 0…+4 °C',9,15,0],
  [3,3,-90,18,72,dry,15,15,12], [4,4,1260,30,2160,frozen,18,25,0],
  [5,2,-40,24,96,chilled,8,12,4], [6,5,220,16,1440,frozen,13,20,0],
  [7,1,-240,20,720,chilled,5,12,0], [8,4,1520,30,96,chilled,11,18,0],
  [9,1,-100,16,144,chilled,4,10,2], [10,6,155,25,1440,frozen,13,25,0],
  [11,3,-32,12,60,chilled,8,15,9], [12,4,1940,24,2160,frozen,5,20,0],
  [13,2,80,14,192,chilled,7,10,0], [14,1,-390,40,4320,dry,3,15,8],
  [15,4,-140,17,2160,dry,7,12,1], [16,2,1610,15,72,chilled,9,10,0],
  [1,7,1450,32,96,chilled,14,20,0]
];
export const sampleOrders = [
  ['DEMO01','new',[[2,2],[4,1]]],['DEMO02','confirmed',[[1,3],[3,1]]],
  ['DEMO03','ready',[[5,1],[9,1]]],['DEMO04','issued',[[3,2],[7,2]]],
  ['DEMO05','cancelled',[[6,2]]]
];

// Два одновременных старта сериализуются по маркеру в meta. Каждый INSERT
// выполняется только под собственным маркером, все записи входят в один batch.
export async function seed(db,now=Date.now()) {
  if(await db.get('SELECT value FROM meta WHERE key=?','seed')) return;
  const marker=crypto.randomUUID(), time=Math.floor(now/60000)*60000;
  const jobs=[["INSERT OR IGNORE INTO meta(key,value) VALUES ('seed',?)",marker]];
  function insert(table,columns,rows) {
    // Маленькие порции параметров укладываются также в лимиты удалённой БД.
    const n=rows[0].length, step=Math.floor(96/n);
    for(let i=0;i<rows.length;i+=step) {
      const part=rows.slice(i,i+step);
      const values=part.map(()=>`(${Array(n).fill('?').join(',')})`).join(',');
      jobs.push([`INSERT INTO ${table}(${columns}) SELECT * FROM (VALUES ${values})
        WHERE (SELECT value FROM meta WHERE key='seed')=?`,...part.flat(),marker]);
    }
  }
  insert('categories','name,icon',categories);
  insert('producers','name,place,about',farms);
  insert('products','image,category,name,unit,price,description',goods);
  insert('batches','product,producer,made,departure,arrival,expiry,capacity,storage,goal,withdrawn',
    batches.map(([product,producer,eta,capacity,hours,storage,,goal,withdrawn])=>{
      const arrival=time+eta*60000, departure=arrival-(eta>0?270:45)*60000;
      const made=departure-60*60000;
      return [product,producer,made,departure,arrival,made+hours*3600000,capacity,storage,goal,withdrawn];
    }));
  const people=Array.from({length:20},(_,i)=>['demo-'+i,time]);
  insert('visitors','id,seen',people);
  insert('votes','visitor,batch,ts',batches.flatMap((b,i)=>people.slice(0,b[6]).map(([id])=>[id,i+1,time])));
  insert('orders','code,visitor,nonce,customer,phone,created,status,updated',
    sampleOrders.map(([code,status],i)=>[code,'demo-'+i,code,'Пример '+(i+1),'+7000000000'+i,time-60000*i,status,time]));
  insert('order_items','code,batch,name,unit,price,qty,source',sampleOrders.flatMap(([code,,lines])=>
    lines.map(([id,qty])=>{
      const [product,producer]=batches[id-1], [,,name,unit,price]=goods[product-1];
      return [code,id,name,unit,price,qty,farms[producer-1].slice(0,2).join(' · ')];
    })));
  await db.batch(jobs);
}
