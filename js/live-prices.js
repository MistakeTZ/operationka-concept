/* Цены на страницах услуг и решений. В HTML уже стоят цены на момент сборки,
   а здесь они обновляются из data/prices.json, чтобы править цены в одном месте. */
(function () {
  const { load, rub, esc } = OKPrices;
  const $$ = s => [...document.querySelectorAll(s)];
  const parts = p => String(p).split(';').map(x => x.trim()).filter(Boolean);
  const cell = p => { const a = parts(p); return a.length === 1 ? esc(a[0]) : a.map(x => `<span>${esc(x)}</span>`).join(''); };
  load().then(P => {
    const min = a => Math.min(...a.filter(n => n != null));
    const tax = (P.extras.find(c => /^Консультации/.test(c.category)) || { items: [] }).items.find(i => /0,5 часа/.test(i.name));
    const K = {
      'acc-min': rub(min(P.accounting.groups.flatMap(g => g.tariffs.map(t => t.ip)))),
      'hello': rub(P.accounting.hello.ip),
      'hr-min': rub(min(P.team.rows.map(r => r.hr))),
      'hrpay-min': rub(min(P.team.rows.map(r => r.hrpay))),
      'hrd-min': rub(min(P.hrd.flatMap(h => h.tiers.map(t => t.price)))),
      'tax-min': tax && tax.price
    };
    $$('[data-k]').forEach(el => { if (K[el.dataset.k]) el.textContent = K[el.dataset.k]; });
    $$('[data-pk]').forEach(el => {
      const [kind, cat, name] = el.dataset.pk.split('|');
      const c = P[kind].find(x => x.category === cat), i = c && c.items.find(x => x.name === name);
      if (i) el.innerHTML = cell(i.price);
    });
    $$('[data-team]').forEach(el => { const [k, i] = el.dataset.team.split('|'); const r = P.team.rows[i]; if (r) el.textContent = rub(r[k]); });
    $$('[data-mil]').forEach(el => { const r = P.military.rows[el.dataset.mil]; if (r) el.textContent = rub(r.withHr); });
    $$('[data-acc]').forEach(el => { const [g, i] = el.dataset.acc.split('|'); const t = P.accounting.groups[g].tariffs[i]; if (t) el.textContent = 'от ' + rub(t.ip); });
    $$('[data-ex]').forEach(el => {
      const [g, name, n, part] = el.dataset.ex.split('|');
      const a = P.accounting.groups.find(x => x.id === g).tariffs.find(t => t.name === name).ul;
      const h = P.team.rows.find(r => +n <= r.max).hrpay * n;
      el.textContent = rub(part === 'a' ? a : part === 'h' ? h : a + h);
    });
  }).catch(() => {});
})();
