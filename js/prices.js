/* Цены ОперационкаОК: один источник — data/prices.json.
   Отсюда берут цены страница услуг, калькулятор на главной и прайс-лист в PDF,
   поэтому после правки prices.json всё обновляется само. */
(function (root) {
  const PDFMAKE = 'https://cdnjs.cloudflare.com/ajax/libs/pdfmake/0.2.12/';
  const BLUE = '#0078E4', INK = '#06214A', MUTED = '#5A6B86', TINT = '#EAF2FD', LINE = '#D5DEEA';

  const rub = n => n == null ? '—' : Number(n).toLocaleString('ru-RU').replace(/\s/g, ' ') + ' ₽';
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const plural = (n, a, b, c) => n % 10 === 1 && n % 100 !== 11 ? a : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? b : c;
  const dateRu = d => new Date(d + (String(d).length === 10 ? 'T12:00:00' : '')).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });

  let cache = null;
  function load(base = '') {
    if (!cache) cache = fetch(base + 'data/prices.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
    return cache;
  }

  // ── PDF ──
  function script(src) {
    return new Promise((ok, fail) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = fail; document.head.appendChild(s); });
  }
  async function pdfmake() {
    if (!root.pdfMake || !root.pdfMake.vfs) { await script(PDFMAKE + 'pdfmake.min.js'); await script(PDFMAKE + 'vfs_fonts.min.js'); }
    return root.pdfMake;
  }
  async function dataUrl(src) {
    try {
      const b = await (await fetch(src)).blob();
      return await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); });
    } catch (e) { return null; }
  }

  const R = t => ({ text: t, alignment: 'right' });
  const th = t => typeof t === 'object' ? Object.assign({ style: 'th' }, t) : { text: t, style: 'th' };
  const table = (widths, head, body) => ({
    table: { headerRows: 1, widths, body: [head.map(th), ...body] },
    layout: {
      hLineWidth: (i, n) => i === 1 ? 1 : (i === 0 || i === n.table.body.length ? 0 : .5), vLineWidth: () => 0,
      hLineColor: i => i === 1 ? INK : LINE, fillColor: r => r === 0 ? TINT : null,
      paddingTop: () => 5, paddingBottom: () => 5, paddingLeft: () => 6, paddingRight: () => 6
    }, margin: [0, 4, 0, 8]
  });
  const price = t => ({ text: t, bold: true, alignment: 'right', noWrap: false });
  const plist = items => table(['*', 165], ['Услуга', R('Цена')], items.map(i => [
    { stack: [i.name, i.note ? { text: i.note, style: 'note' } : ''] },
    price(String(i.price).split(';').map(x => x.trim()).filter(Boolean).join('\n'))
  ]));

  function buildDoc(P, logo, today) {
    const c = [];
    const h1 = t => c.push({ text: t, style: 'h1', headlineLevel: 1 });
    const h2 = t => c.push({ text: t, style: 'h2', headlineLevel: 1 });
    const p = (t, st = 'p') => c.push({ text: t, style: st });

    c.push({ columns: [logo ? { image: logo, width: 150 } : { text: 'ОперационкаОК', style: 'brand' },
      { stack: [{ text: 'Прайс-лист', bold: true, fontSize: 11, color: INK }, { text: 'Цены от ' + dateRu(P.updated), style: 'meta' }, { text: 'Сформирован ' + dateRu(today), style: 'meta' }], alignment: 'right' }], margin: [0, 0, 0, 14] });
    c.push({ text: 'Услуги и цены', style: 'title' });
    p('Бухгалтерия, кадры и HR по подписке, разовые услуги. Цены в рублях. ' + P.source + '.', 'lead');

    // бухгалтерия
    h1('Бухгалтерия по подписке, в месяц');
    P.accounting.groups.forEach(g => {
      const stat = g.tariffs.some(t => t.stat);
      h2(g.title);
      p(g.who + '. ' + (g.extra || ''), 'note');
      const head = ['Тариф', 'Документов', 'Счета и акты', 'Счета и кассы', 'Консультации', ...(stat ? ['Статистика'] : []), R('ИП'), R('ООО')];
      const w = stat ? [62, '*', '*', '*', '*', 48, 58, 58] : [62, '*', '*', '*', '*', 58, 58];
      c.push(table(w, head, g.tariffs.map(t => [{ text: t.name, bold: true }, 'до ' + t.docs, 'до ' + t.prep, `${t.accounts} р/с, ${t.kkt} ККТ`, t.hours ? t.hours + ' ч в мес.' : '—', ...(stat ? [t.stat ? 'да' : '—'] : []), price(rub(t.ip)), price(rub(t.ul))])));
    });
    const A = P.accounting;
    c.push(table(['*', 70, 70], ['Особые тарифы', R('ИП'), R('ООО')], [
      [{ stack: [{ text: A.hello.name, bold: true }, { text: A.hello.text, style: 'note' }] }, price(rub(A.hello.ip)), price(rub(A.hello.ul))],
      [{ stack: [{ text: A.exclusive.name, bold: true }, { text: A.exclusive.text, style: 'note' }] }, { text: 'индивидуально', alignment: 'right', colSpan: 2 }, '']
    ]));
    const X = P.addons;
    c.push(table(['*', 165], ['Сверх тарифа', R('Цена')], [
      [`Пакет из ${X.docPackSize} документов`, price(rub(X.docPack))],
      ['Дополнительный расчётный счёт', price(rub(X.account) + ' в мес.')],
      ['Дополнительная онлайн-касса', price(rub(X.kkt) + ' в мес.')],
      ['Дополнительный магазин, в т. ч. на маркетплейсе', price(rub(X.shop) + ' в мес.')],
      ['Пакет «НДС для УСН»', price(rub(X.vatUsn) + ' в мес.')]
    ]));
    c.push({ ul: A.notes, style: 'note', margin: [0, 0, 0, 6] });

    // кадры
    h1('Кадры и зарплата, за сотрудника в месяц');
    c.push(table(['*', 120, 120], ['Сотрудников', R('Кадровый учёт'), R('Кадры и зарплата')], P.team.rows.map(r => [r.label, price(rub(r.hr)), price(rub(r.hrpay))])));
    c.push({ columns: [
      { stack: [{ text: 'Кадровый учёт', bold: true }, { ul: P.team.included.hr }] },
      { stack: [{ text: 'Кадры и зарплата', bold: true }, { ul: P.team.included.hrpay }] }
    ], columnGap: 16, style: 'p' });
    c.push({ ul: P.team.notes, style: 'note', margin: [0, 4, 0, 6] });
    h2('Воинский учёт');
    p(P.military.note, 'note');
    c.push(table(['*', 95, 105, 115], ['Военнообязанных', R('Отдельно'), R('С кадровым учётом'), R('С кадрами и зарплатой')], P.military.rows.map(r => [r.label, price(rub(r.alone)), price(rub(r.withHr)), price(rub(r.withHrPay))])));

    // HR-департамент
    P.hrd.forEach((t, i) => {
      const card = [
        { text: [{ text: t.name, style: 'h2inline' }, { text: '  ' + t.for, color: BLUE, fontSize: 9 }], margin: [0, 6, 0, 0] },
        { text: t.tiers.map(x => `${x.label}: ${rub(x.price)}`).join('   ·   '), margin: [0, 3, 0, 3], bold: true },
        t.base ? { text: `Всё из «${t.base}», плюс:`, italics: true, color: MUTED } : { text: 'Что входит:', italics: true, color: MUTED },
        { ul: t.plus, margin: [0, 0, 0, 4] }
      ];
      // заголовок раздела не отрываем от первого тарифа
      if (!i) card.unshift({ text: 'HR-департамент по подписке', style: 'h1' }, { text: 'Для ООО. Цена за сотрудника в месяц, плюсом к тарифу бухгалтерии.', style: 'note' });
      c.push({ unbreakable: true, stack: card });
    });

    h1('Разовые HR-услуги');
    P.oneoff.forEach(g => { h2(g.category); c.push(plist(g.items)); });
    h1('Дополнительные услуги');
    P.extras.forEach(g => { h2(g.category); c.push(plist(g.items)); });

    h1('Регистрация бизнеса — бесплатно');
    c.push({ ul: P.registration.items, style: 'p' });
    p(P.registration.text, 'note');

    h1('Условия');
    p(P.conditions.applicability);
    p(P.conditions.exceptions, 'note');
    p('Считаем индивидуально:', 'p');
    c.push({ ul: P.conditions.notApplicable, style: 'note' });
    p('Прайс-лист носит информационный характер и не является публичной офертой. Условия оказания услуг — в договоре и приложениях к нему.', 'note');

    return {
      pageSize: 'A4', pageMargins: [40, 40, 40, 50], content: c,
      pageBreakBefore: (cur, next) => cur.headlineLevel === 1 && next.length < 10,
      info: { title: 'Прайс-лист ОперационкаОК', author: 'ООО «ОПЕРАЦИОНКА-ОК»' },
      footer: (cur, total) => ({ columns: [{ text: 'ОперационкаОК · +7 (499) 919-12-04 · hello@operatsionka-ok.ru', style: 'meta' }, { text: `${cur} / ${total}`, alignment: 'right', style: 'meta' }], margin: [40, 16, 40, 0] }),
      defaultStyle: { font: 'Roboto', fontSize: 9, color: INK, lineHeight: 1.15 },
      styles: {
        title: { fontSize: 24, bold: true, color: INK, margin: [0, 0, 0, 4] },
        lead: { fontSize: 10, color: MUTED, margin: [0, 0, 0, 8] },
        h1: { fontSize: 15, bold: true, color: BLUE, margin: [0, 16, 0, 6] },
        h2: { fontSize: 11, bold: true, color: INK, margin: [0, 8, 0, 2] },
        h2inline: { fontSize: 12, bold: true, color: INK },
        th: { bold: true, fontSize: 8, color: MUTED },
        p: { margin: [0, 2, 0, 4] },
        note: { fontSize: 8, color: MUTED, margin: [0, 1, 0, 3] },
        meta: { fontSize: 8, color: MUTED },
        brand: { fontSize: 16, bold: true, color: BLUE }
      }
    };
  }

  async function downloadPdf(btn, base = '') {
    const label = btn && btn.innerHTML;
    if (btn) { btn.disabled = true; btn.textContent = 'Готовим PDF…'; }
    try {
      const [P, pm, logo] = await Promise.all([load(base), pdfmake(), dataUrl(base + 'img/logo.png')]);
      const today = new Date();
      const iso = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
      pm.createPdf(buildDoc(P, logo, iso)).download(`operatsionka-ok-prays-${iso}.pdf`);
      if (btn) { btn.disabled = false; btn.innerHTML = label; }
    } catch (e) {
      if (btn) { btn.textContent = 'Не получилось, попробуйте ещё раз'; setTimeout(() => { btn.disabled = false; btn.innerHTML = label; }, 3000); }
    }
  }

  root.OKPrices = { load, rub, esc, plural, dateRu, buildDoc, downloadPdf };
})(typeof window !== 'undefined' ? window : globalThis);
