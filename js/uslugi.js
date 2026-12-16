/* Страница «Цены» (tseny.html): все цены рисуются из data/prices.json через OKPrices. */
(function () {
  const { load, rub, esc, dateRu, downloadPdf } = OKPrices;
  const $ = s => document.querySelector(s);
  const set = (sel, html) => { const el = $(sel); if (el) el.innerHTML = html; };
  const ul = (items, cls = 'chk-list') => `<ul class="${cls}">${items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>`;
  const mark = y => y
    ? '<span class="mk y"><svg><use href="#i-y"/></svg><span class="vh">да</span></span>'
    : '<span class="mk p"><svg><use href="#i-p"/></svg><span class="vh">нет</span></span>';

  function accTable(g) {
    const stat = g.tariffs.some(t => t.stat);
    const head = `<tr><th>Тариф</th><th>Документов в учёте</th><th>Подготовка счетов и актов</th><th>Счета и кассы</th>${stat ? '<th>Статистика</th>' : ''}<th>Консультации</th><th class="pr">ИП</th><th class="pr">ООО</th></tr>`;
    // data-l: подпись значения в списке, в который таблица превращается на телефоне
    const body = g.tariffs.map(t => `<tr><th>${esc(t.name)}</th><td data-l="Документов в учёте">до ${t.docs}</td><td data-l="Подготовка счетов и актов">до ${t.prep}</td><td data-l="Счета и кассы">${t.accounts} р/с, ${t.kkt} ККТ</td>${stat ? `<td data-l="Статистика">${mark(t.stat)}</td>` : ''}<td data-l="Консультации">${t.hours ? t.hours + ' ч в месяц' : '—'}</td><td class="pr" data-l="ИП">${rub(t.ip)}</td><td class="pr" data-l="ООО">${rub(t.ul)}</td></tr>`).join('');
    return `<div class="tbox"><div class="tbox-h"><h3 class="sub">${esc(g.title)}</h3><p class="subl">${esc(g.who)}.${g.extra ? ' ' + esc(g.extra) : ''}</p></div><div class="scroll"><table class="pt"><thead>${head}</thead><tbody>${body}</tbody></table></div></div>`;
  }

  const price = p => {
    const parts = String(p).split(';').map(x => x.trim()).filter(Boolean);
    return parts.length === 1 ? `<b>${esc(parts[0])}</b>` : `<b class="multi">${parts.map(x => `<span>${esc(x)}</span>`).join('')}</b>`;
  };
  const plist = items => `<ul class="pl">${items.map(i => `<li><span class="n">${esc(i.name)}${i.note ? `<small>${esc(i.note)}</small>` : ''}</span>${price(i.price)}</li>`).join('')}</ul>`;
  const accordion = cats => cats.map((c, k) => `<details${k ? '' : ' open'}><summary><span>${esc(c.category)} <em>${c.items.length}</em></span><i aria-hidden="true"></i></summary><div class="ans">${plist(c.items)}</div></details>`).join('');

  function render(P) {
    const A = P.accounting;
    set('#pDate', dateRu(P.updated).replace(/ г\.$/, ''));
    set('#accGroups', A.groups.map(accTable).join(''));
    set('#accSpecial', `
      <div class="tc tc-g"><h3>${esc(A.hello.name)}</h3><p class="for">Нет деятельности</p><div class="price"><div><span>ИП</span><b>${rub(A.hello.ip)}</b></div><div><span>ООО</span><b>${rub(A.hello.ul)}</b></div></div><p class="d">${esc(A.hello.text)}</p></div>
      <div class="tc tc-n"><h3>${esc(A.exclusive.name)}</h3><p class="for">Филиалы, большие объёмы, особые условия</p><div class="price"><div><span>Стоимость</span><b>индивидуально</b></div></div><p class="d">${esc(A.exclusive.text)}</p></div>`);
    const X = P.addons;
    set('#accNotes', [...A.notes.slice(1),
      `Сверх тарифа: пакет из ${X.docPackSize} документов — ${rub(X.docPack)}, расчётный счёт — ${rub(X.account)}, онлайн-касса — ${rub(X.kkt)}, магазин — ${rub(X.shop)}, «НДС для УСН» — ${rub(X.vatUsn)} в месяц.`
    ].map(n => `<li>${esc(n)}</li>`).join(''));

    set('#teamRows', P.team.rows.map(r => `<tr><th>${esc(r.label)}</th><td class="pr">${rub(r.hr)}</td><td class="pr">${rub(r.hrpay)}</td></tr>`).join(''));
    set('#teamNotes', P.team.notes.map(n => `<li>${esc(n)}</li>`).join(''));
    const inc = P.team.included;
    set('#teamInc', `<div><h3>Кадровый учёт</h3>${ul(inc.hr)}</div>
      <div><h3>Кадры и зарплата</h3><p class="base">Всё из «Кадрового учёта», плюс:</p>${ul(inc.hrpay.filter(x => !/^Всё из/.test(x)))}</div>`);
    set('#milNote', esc(P.military.note));
    set('#milRows', P.military.rows.map(r => `<tr><th>${esc(r.label)}${/человек/.test(r.label) ? '' : '<span class="pers">&nbsp;человек</span>'}</th><td class="pr" data-l="Отдельно">${rub(r.alone)}</td><td class="pr" data-l="С кадровым учётом">${rub(r.withHr)}</td><td class="pr" data-l="С кадрами и зарплатой">${rub(r.withHrPay)}</td></tr>`).join(''));

    set('#hrdCards', P.hrd.map(t => `<article class="hc"><h3>${esc(t.name)}</h3><p class="hc-for">${esc(t.for)}</p>
      <ul class="hc-t">${t.tiers.map(x => `<li><span>${esc(x.label)}</span><b>${rub(x.price)}</b></li>`).join('')}</ul>
      <p class="hc-u">за сотрудника в месяц, плюсом к тарифу бухгалтерии</p>
      ${t.base ? `<p class="base">Всё из «${esc(t.base)}», плюс:</p>` : '<p class="base">Что входит:</p>'}${ul(t.plus)}</article>`).join(''));

    set('#oneoff', accordion(P.oneoff));
    set('#extras', accordion(P.extras));
    set('#regList', P.registration.items.map(i => `<li>${esc(i)}<b>бесплатно</b></li>`).join(''));
    set('#regText', esc(P.registration.text));
    set('#condA', esc(P.conditions.applicability));
    set('#condB', esc(P.conditions.exceptions));
    set('#condC', P.conditions.notApplicable.map(x => `<li>${esc(x)}</li>`).join(''));
  }

  load().then(render).catch(() => set('#accGroups', '<p class="subl">Не удалось загрузить цены. Обновите страницу.</p>'));
  document.querySelectorAll('[data-pdf]').forEach(b => b.addEventListener('click', () => downloadPdf(b)));
})();
