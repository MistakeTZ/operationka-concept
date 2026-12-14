// Статьи из data/blog.json (его обновляет scripts/blog.mjs по расписанию).
// <div data-blog="3"> — последние три статьи; <div data-blog> — все, с фильтром [data-blog-filter].
(() => {
  const MON = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const day = s => { const [y, m, d] = s.split('-').map(Number); return d + ' ' + MON[m - 1] + ' ' + y; };
  const ICON = {
    dzen: '<svg aria-hidden="true"><use href="#s-dzen"/></svg>',
    vc: '<svg aria-hidden="true"><use href="#s-vc"/></svg>',
  };
  const card = (a, big) => {
    const main = a.links.dzen || a.links.vc;
    const src = [a.links.dzen && `<a class="src" href="${esc(a.links.dzen)}" target="_blank" rel="noopener">${ICON.dzen}Дзен</a>`,
                 a.links.vc && `<a class="src" href="${esc(a.links.vc)}" target="_blank" rel="noopener">${ICON.vc}vc.ru</a>`].filter(Boolean).join('');
    return `<article class="post${big ? ' big' : ''}" data-src="${Object.keys(a.links).join(' ')}">
      <a class="post-img" href="${esc(main)}" target="_blank" rel="noopener" tabindex="-1" aria-hidden="true">${a.cover ? `<img src="${esc(a.cover)}" alt="" width="720" height="480" loading="lazy" decoding="async">` : ''}</a>
      <div class="post-b"><time datetime="${a.date}">${day(a.date)}</time>
        <h3><a href="${esc(main)}" target="_blank" rel="noopener">${esc(a.title)}</a></h3>
        ${a.excerpt ? `<p>${esc(a.excerpt)}</p>` : ''}
        <div class="post-src">${src}</div></div>
    </article>`;
  };
  let data;
  const load = () => data || (data = fetch('data/blog.json', { cache: 'no-cache' }).then(r => r.json()));
  function fill(box) {
    const n = +box.dataset.blog || 0;
    load().then(j => {
      const items = n ? j.items.slice(0, n) : j.items;
      box.innerHTML = items.map((a, i) => card(a, !n && i === 0)).join('');
      box.setAttribute('aria-busy', 'false');
      const f = document.querySelector('[data-blog-filter]');
      if (f && !n) f.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
        f.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
        const s = b.dataset.s;
        box.querySelectorAll('.post').forEach(p => { p.hidden = s !== 'all' && !p.dataset.src.includes(s); });
      }));
      const u = document.querySelector('[data-blog-updated]');
      if (u && j.updated) u.textContent = new Date(j.updated).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
    }).catch(() => { box.innerHTML = '<p class="post-err">Не удалось загрузить статьи. Они есть в <a href="https://dzen.ru/id/6a3fa76f57d3aa3e147865af">Дзене</a> и на <a href="https://vc.ru/id6022355">vc.ru</a>.</p>'; });
  }
  document.querySelectorAll('[data-blog]').forEach(box => {
    if (!box.dataset.blog || !('IntersectionObserver' in window)) return fill(box);
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); fill(box); } }, { rootMargin: '800px 0px' });
    io.observe(box);
  });
})();
