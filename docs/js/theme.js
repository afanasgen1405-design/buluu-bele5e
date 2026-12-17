// Небольшой синхронный кэш устраняет мигание до получения настройки из БД.
try {
  if (localStorage.getItem('buluu-theme') === 'dark') document.documentElement.dataset.theme='dark';
} catch { /* Приватный режим браузера не мешает загрузке витрины. */ }
