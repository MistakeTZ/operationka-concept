/* Общее для всех страниц: cookie, Метрика, чат, формы, подбор компании.
   Настройки можно переопределить до подключения файла: window.OK_CONFIG = { ... } */
(function () {
  const PROD = /(^|\.)operatsionka-ok\.ru$/.test(location.hostname);
  const CFG = Object.assign({
    metrika: 108543328,          // счётчик Яндекс.Метрики; грузится только после согласия на cookie
    jivo: 'JySFIHLfU8',          // виджет чата Jivo
    services: PROD,              // Метрика и чат работают только на боевом домене
    demo: !PROD,                 // на концепте формы ничего не отправляют
    formEndpoints: [],           // куда отправлять заявки (POST, JSON), например ['/submit_new.php']
    checko: { url: '', key: '' } // подбор компании. Ключ в браузере виден всем, лучше url своего сервера-посредника
  }, window.OK_CONFIG);

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
  const addScript = src => { const s = document.createElement('script'); s.async = true; s.src = src; document.head.append(s); };

  /* ---------- Метрика и чат ---------- */
  let metrikaOn = false;
  function metrika() {
    if (metrikaOn || !CFG.services || !CFG.metrika) return;
    metrikaOn = true;
    window.ym = window.ym || function () { (window.ym.a = window.ym.a || []).push(arguments); };
    window.ym.l = Date.now();
    addScript('https://mc.yandex.ru/metrika/tag.js?id=' + CFG.metrika);
    window.ym(CFG.metrika, 'init', { ssr: true, webvisor: true, clickmap: true, ecommerce: 'dataLayer', referrer: document.referrer, url: location.href, accurateTrackBounce: true, trackLinks: true });
  }
  if (CFG.services && CFG.jivo) {
    const go = () => setTimeout(() => addScript('https://code.jivo.ru/widget/' + CFG.jivo), 2000);
    document.readyState === 'complete' ? go() : addEventListener('load', go);
  }

  /* ---------- Согласие на cookie ---------- */
  const COOKIE = 'cookiesAccepted'; // то же имя, что на прежнем сайте: старое согласие продолжит действовать
  const choice = (document.cookie.match(/(?:^|; )cookiesAccepted=(true|false)/) || [])[1];
  if (choice === 'true') metrika();
  if (!choice) {
    const box = el('section', 'cookie');
    box.setAttribute('aria-label', 'Файлы cookie');
    box.innerHTML = '<p>Мы используем cookie-файлы для обеспечения работы сайта и анализа посещаемости с помощью Яндекс.Метрики. <a>Подробнее</a></p><div><button type="button" data-v="true">Согласен</button><button type="button" data-v="false">Не согласен</button></div>';
    const docs = $('.foot a[href$="cookies.html"]');
    $('a', box).href = docs ? docs.getAttribute('href') : 'cookies.html';
    $$('button', box).forEach(b => b.addEventListener('click', () => {
      document.cookie = COOKIE + '=' + b.dataset.v + '; path=/; max-age=31536000; SameSite=Lax';
      box.remove();
      if (b.dataset.v === 'true') metrika();
    }));
    document.body.append(box);
  }

  /* ---------- Формы ---------- */
  const digits = v => v.replace(/\D/g, '');
  const isMail = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
  const EMPTY = {
    name: 'Напишите, как к вам обращаться',
    phone: 'Укажите телефон, чтобы мы могли перезвонить',
    company: 'Укажите название компании или ИНН',
    contact: 'Укажите почту или ник в Telegram',
    email: 'Укажите электронную почту',
    agree: 'Без этого согласия мы не можем принять заявку'
  };
  const DONE = {
    consult: ['Заявка принята', 'Перезвоним в течение рабочего дня и договоримся о времени.'],
    audit: ['Заявка на аудит принята', 'Позвоним, уточним объём учёта и назовём стоимость.'],
    partner: ['Заявка принята', 'Свяжемся с вами и расскажем об условиях.'],
    checklist: ['Чек-лист уже в пути', 'Пришлём PDF на почту, которую вы указали.'],
    digest: ['Вы подписаны', 'Дайджест приходит раз в 2 недели.']
  };

  function problem(f) {
    const v = f.value.trim();
    if (f.type === 'checkbox') return f.required && !f.checked ? EMPTY[f.name] : '';
    if (!v) return f.required ? EMPTY[f.name] || 'Заполните это поле' : '';
    if (f.type === 'tel' && digits(v).length < 10) return 'В номере не хватает цифр';
    if (f.type === 'email' && !isMail(v)) return 'Проверьте адрес, например name@company.ru';
    if (f.name === 'contact' && !isMail(v) && !/^(@|https?:\/\/t\.me\/|t\.me\/)?[a-z]\w{3,}$/i.test(v)) return 'Похоже на опечатку. Например, name@company.ru или @username';
    return '';
  }
  function mark(f, text) {
    // ошибка живёт внутри подписи поля, поэтому её слышно и в скринридере; у поля рассылки подписи нет
    const host = f.closest('label') || f.closest('form');
    let e = $('.err', host);
    f.setAttribute('aria-invalid', String(!!text));
    if (!text) { if (e) e.remove(); return; }
    if (!e) { e = el('span', 'err'); e.id = f.id + '-err'; host.append(e); if (host.tagName === 'FORM') f.setAttribute('aria-describedby', e.id); }
    e.textContent = text;
  }

  async function send(data) {
    if (CFG.demo) return new Promise(r => setTimeout(r, 350));
    if (!CFG.formEndpoints.length) throw new Error('formEndpoints не заданы');
    const all = await Promise.all(CFG.formEndpoints.map(u => fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })));
    for (const r of all) {
      const j = await r.json().catch(() => ({}));
      if (!r.ok || j.success === false) throw new Error(j.error || 'HTTP ' + r.status);
    }
  }

  $$('form[data-form]').forEach(form => {
    const kind = form.dataset.form;
    const fields = $$('input:not([type=radio]):not([readonly]), textarea', form);
    const btn = $('button[type=submit]', form);
    const label = btn.textContent;
    const done = $('.done', form) || $('.done', form.parentElement);
    form.noValidate = true;

    fields.forEach(f => f.addEventListener(f.type === 'checkbox' ? 'change' : 'input', () => { if (f.getAttribute('aria-invalid') === 'true') mark(f, problem(f)); }));

    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (btn.disabled) return;
      const old = $('.fail', form.parentElement); if (old) old.remove();
      const bad = fields.filter(f => { const p = problem(f); mark(f, p); return p; });
      if (bad.length) { bad[0].focus(); return; }

      const data = { form: kind };
      new FormData(form).forEach((v, k) => { data[k] = String(v).trim(); });
      // на прежнем сайте почта или Telegram уходили в поле email
      if (data.contact) { data.email = data.contact; delete data.contact; }
      $$('input[type=checkbox]', form).forEach(c => { data[c.name] = c.checked; });

      btn.disabled = true; btn.textContent = 'Отправляем…';
      try {
        await send(data);
        const [title, text] = DONE[kind] || DONE.consult;
        done.replaceChildren(el('b', '', title), el('span', '', text));
        if (CFG.demo) done.append(el('small', '', 'Это концепт: данные никуда не отправлены.'));
        done.hidden = false; done.tabIndex = -1; done.setAttribute('role', 'status');
        form.classList.add('sent');
        done.focus({ preventScroll: true });
      } catch (err) {
        const fail = el('p', 'fail'); fail.setAttribute('role', 'alert');
        fail.append('Не получилось отправить, данные в форме сохранились. Попробуйте ещё раз или позвоните: ');
        const a = el('a', '', '+7 (499) 919-12-04'); a.href = 'tel:+74999191204'; fail.append(a);
        btn.closest('.subs') ? form.after(fail) : btn.after(fail);
        fail.scrollIntoView({ block: 'nearest' });
        console.error('Форма не отправлена:', err);
      } finally { btn.disabled = false; btn.textContent = label; }
    });

    const dlg = form.closest('dialog');
    if (dlg) dlg.addEventListener('close', () => {
      if (!form.classList.contains('sent')) return;
      form.reset(); form.classList.remove('sent'); done.hidden = true;
    });
  });

  /* ---------- Подбор компании по ИНН или названию ---------- */
  const txt = v => v == null ? '' : typeof v === 'string' ? v : Array.isArray(v) ? txt(v[0]) : txt(v.АдресРФ || v['#text'] || v.Наим || v.text || '');
  const api = (method, params) => fetch(CFG.checko.url + '/' + method + '?' + new URLSearchParams(CFG.checko.key ? { key: CFG.checko.key, ...params } : params))
    .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  async function findCompany(q) {
    if (CFG.demo && !CFG.checko.url) return [
      { name: 'ООО «Пример»', inn: '7700000000', kpp: '770001001', address: 'Москва' },
      { name: 'ИП Примеров Иван Иванович', inn: '770000000000', kpp: '', address: 'Пермский край' }
    ];
    if (/^\d+$/.test(q)) {
      const r = await api('company', { inn: q }), c = r.data;
      if (!c || (r.meta && r.meta.status !== 'ok')) return [];
      const name = c.НаимСокр || c.НаимПолн || c.ФИОПолн || c.ФИО || 'Без названия';
      return [{ name: c.КПП || /^ИП /.test(name) ? name : 'ИП ' + name, inn: c.ИНН || c.ИННФЛ || q, kpp: c.КПП || '', address: txt(c.ЮрАдрес) || txt(c.Адрес) || txt(c.Регион) }];
    }
    const p = { by: 'name', active: 'true', limit: '10', query: q };
    const [org, ent] = await Promise.all([api('search', { ...p, obj: 'org' }), api('search', { ...p, obj: 'ent' })]);
    const rows = r => (r.data && r.data.Записи) || [];
    return [
      ...rows(org).map(c => ({ name: c.НаимСокр || c.НаимПолн, inn: c.ИНН, kpp: c.КПП || '', address: txt(c.ЮрАдрес) || txt(c.Адрес) })),
      ...rows(ent).map(c => ({ name: 'ИП ' + c.ФИО, inn: c.ИНН, kpp: '', address: txt(c.Адрес) || txt(c.Регион) }))
    ];
  }

  const co = $('#aCo');
  if (co) {
    const inn = $('#aInn'), kpp = $('#aKpp');
    const ready = CFG.demo || CFG.checko.url;
    if (!ready) [inn, kpp].forEach(i => { i.readOnly = false; i.removeAttribute('tabindex'); i.inputMode = 'numeric'; i.placeholder = 'необязательно'; });
    const list = el('ul', 'sug'); list.id = 'aCoList'; list.hidden = true; list.setAttribute('role', 'listbox'); list.setAttribute('aria-label', 'Найденные компании');
    const wrap = el('div', 'sug-w'); wrap.append(list); co.closest('label').after(wrap);
    Object.entries({ role: 'combobox', 'aria-autocomplete': 'list', 'aria-controls': list.id, 'aria-expanded': 'false', autocomplete: 'off' }).forEach(([k, v]) => co.setAttribute(k, v));
    let items = [], at = -1, timer, turn = 0;
    const close = () => { list.hidden = true; at = -1; co.setAttribute('aria-expanded', 'false'); co.removeAttribute('aria-activedescendant'); };
    const open = () => { list.hidden = false; co.setAttribute('aria-expanded', 'true'); };
    const pick = c => { co.value = c.name; inn.value = c.inn || ''; kpp.value = c.kpp || ''; if (!c.kpp) kpp.placeholder = 'у ИП нет КПП'; mark(co, ''); close(); };
    const move = i => {
      at = (i + items.length) % items.length;
      $$('[role=option]', list).forEach((o, k) => o.setAttribute('aria-selected', String(k === at)));
      co.setAttribute('aria-activedescendant', 'aCo-' + at);
      list.children[at].scrollIntoView({ block: 'nearest' });
    };
    const note = t => { items = []; list.replaceChildren(el('li', 'sug-n', t)); open(); };
    co.addEventListener('input', () => {
      clearTimeout(timer); turn++;
      const q = co.value.trim(), d = /^[\d\s]+$/.test(q) ? digits(q) : '';
      if (ready) { inn.value = kpp.value = ''; kpp.placeholder = 'заполнится сам'; }
      if (d.length === 10 || d.length === 12) inn.value = d;
      if (!ready || (d ? d.length !== 10 && d.length !== 12 : q.length < 3)) { close(); return; }
      const my = turn;
      timer = setTimeout(async () => {
        try {
          const found = await findCompany(d || q);
          if (my !== turn) return;
          if (!found.length) { note('Не нашли. Оставьте как есть, уточним по телефону.'); return; }
          items = found;
          list.replaceChildren(...found.map((c, i) => {
            const li = el('li'); li.id = 'aCo-' + i; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', 'false');
            li.append(el('b', '', c.name), el('span', '', ['ИНН ' + c.inn, c.address].filter(Boolean).join(' · ')));
            li.addEventListener('mousedown', e => { e.preventDefault(); pick(c); });
            return li;
          }));
          if (CFG.demo && !CFG.checko.url) list.append(el('li', 'sug-n', 'На концепте показываем примеры, на сайте здесь будут настоящие компании.'));
          open();
        } catch (err) { if (my === turn) close(); console.error('Подбор компании:', err); }
      }, 300);
    });
    co.addEventListener('keydown', e => {
      if (list.hidden || !items.length) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); move(at + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); move(at < 0 ? items.length - 1 : at - 1); }
      else if (e.key === 'Enter' && at >= 0) { e.preventDefault(); pick(items[at]); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    });
    co.addEventListener('blur', () => setTimeout(close, 120));
  }
})();
