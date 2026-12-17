-- Схема 1. Время в миллисекундах Unix, деньги в целых рублях.
-- Один и тот же SQL выполняется локальной SQLite и миграцией D1.
CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY, value TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS admins (
  login TEXT PRIMARY KEY CHECK(login = 'admin'),
  salt TEXT NOT NULL, digest TEXT NOT NULL, owner TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin' CHECK(role='admin')
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS sessions (
  hash TEXT PRIMARY KEY, login TEXT NOT NULL REFERENCES admins(login) ON DELETE CASCADE,
  expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS attempts (
  id INTEGER PRIMARY KEY, scope TEXT NOT NULL, ts INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS visitors (
  id TEXT PRIMARY KEY, theme TEXT CHECK(theme IN ('light','dark')), seen INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  icon TEXT NOT NULL, rev INTEGER NOT NULL DEFAULT 1
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS producers (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, place TEXT NOT NULL,
  about TEXT NOT NULL, rev INTEGER NOT NULL DEFAULT 1, UNIQUE(name,place)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS photos (
  id TEXT PRIMARY KEY, jpeg TEXT NOT NULL, created INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  name TEXT NOT NULL, unit TEXT NOT NULL, price INTEGER NOT NULL CHECK(price>0),
  description TEXT NOT NULL, image TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0,
  rev INTEGER NOT NULL DEFAULT 1, CHECK(category IS NOT NULL OR archived=1)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS batches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product INTEGER NOT NULL REFERENCES products(id),
  producer INTEGER NOT NULL REFERENCES producers(id),
  made INTEGER NOT NULL, departure INTEGER NOT NULL, arrival INTEGER NOT NULL,
  expiry INTEGER NOT NULL, storage TEXT NOT NULL,
  capacity INTEGER NOT NULL CHECK(capacity>0), withdrawn INTEGER NOT NULL DEFAULT 0,
  goal INTEGER NOT NULL CHECK(goal>0), paused INTEGER NOT NULL DEFAULT 0,
  rev INTEGER NOT NULL DEFAULT 1, CHECK(withdrawn BETWEEN 0 AND capacity),
  CHECK(made<=departure AND departure<=arrival AND arrival<expiry)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS votes (
  visitor TEXT NOT NULL REFERENCES visitors(id), batch INTEGER NOT NULL REFERENCES batches(id),
  ts INTEGER NOT NULL, PRIMARY KEY(visitor,batch)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS favorites (
  visitor TEXT NOT NULL REFERENCES visitors(id), product INTEGER NOT NULL REFERENCES products(id),
  PRIMARY KEY(visitor,product)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS cart (
  visitor TEXT NOT NULL REFERENCES visitors(id), batch INTEGER NOT NULL REFERENCES batches(id),
  qty INTEGER NOT NULL CHECK(qty BETWEEN 1 AND 999), PRIMARY KEY(visitor,batch)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS orders (
  code TEXT PRIMARY KEY, visitor TEXT NOT NULL REFERENCES visitors(id), nonce TEXT NOT NULL,
  customer TEXT NOT NULL, phone TEXT NOT NULL, created INTEGER NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('new','confirmed','ready','issued','cancelled')),
  updated INTEGER NOT NULL, UNIQUE(visitor,nonce)
);
--> statement-breakpoint
-- Снимок на момент бронирования сохраняет историю при смене цен или удалении товара.
CREATE TABLE IF NOT EXISTS order_items (
  code TEXT NOT NULL REFERENCES orders(code), batch INTEGER NOT NULL REFERENCES batches(id),
  name TEXT NOT NULL, unit TEXT NOT NULL, price INTEGER NOT NULL CHECK(price>0),
  qty INTEGER NOT NULL CHECK(qty>0), source TEXT NOT NULL, PRIMARY KEY(code,batch)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS by_batch ON order_items(batch);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS by_buyer ON orders(visitor,created);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS by_vote ON votes(batch);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS by_product ON batches(product);
--> statement-breakpoint
-- Никакого дублирования остатка. Выданное остаётся расходом, отмена освобождает объём.
CREATE VIEW IF NOT EXISTS stock AS
 WITH usage AS (
   SELECT i.batch, SUM(i.qty) AS used,
     SUM(CASE WHEN o.status='issued' THEN i.qty ELSE 0 END) AS issued
   FROM order_items i JOIN orders o USING(code) WHERE o.status<>'cancelled' GROUP BY i.batch
 ), demand AS (SELECT batch, COUNT(*) AS votes FROM votes GROUP BY batch)
 SELECT b.*, p.category, p.name, p.unit, p.price, p.description, p.image, p.archived,
   p.rev AS product_rev, f.name AS farm, f.place, f.about, f.rev AS farm_rev,
   COALESCE(d.votes,0) AS votes, COALESCE(u.issued,0) AS issued,
   COALESCE(u.used,0)-COALESCE(u.issued,0) AS reserved,
   b.capacity-b.withdrawn-COALESCE(u.used,0) AS available
 FROM batches b JOIN products p ON p.id=b.product JOIN producers f ON f.id=b.producer
 LEFT JOIN usage u ON u.batch=b.id LEFT JOIN demand d ON d.batch=b.id;
