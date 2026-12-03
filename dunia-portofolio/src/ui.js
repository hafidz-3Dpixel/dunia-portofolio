// Renderer isi panel per zona. Semua teks diambil dari src/i18n.
// Output berupa string HTML; semua nilai di-escape.

import fotoUrl from './assets/foto.jpg';

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const tags = (arr) => `<div class="tags">${arr.map((x) => `<span class="tag">${esc(x)}</span>`).join('')}</div>`;
const bullets = (arr) => `<ul class="bullets">${arr.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;

const stats = (arr) =>
  `<div class="stats">${arr.map(([n, l]) => `<div class="stat"><b>${esc(n)}</b><span>${esc(l)}</span></div>`).join('')}</div>`;

function head(kicker, title, sub) {
  return `<div class="p-kicker">${esc(kicker)}</div><h2 id="panel-title">${esc(title)}</h2>${
    sub ? `<div class="p-sub">${esc(sub)}</div>` : ''
  }`;
}

function renderYard(t) {
  return `${head(t.welcome.kicker, t.welcome.title, t.profile.tagline)}
    ${t.welcome.text.map((p) => `<p class="lead">${esc(p)}</p>`).join('')}
    <p class="note">${esc(t.welcome.tip)}</p>
    <div class="controls-grid">
      ${['move', 'run', 'jump', 'look', 'zoom', 'interact', 'map', 'music']
        .map((k) => `<div class="ctl"><span>${esc(t.controls[k][0])}</span><kbd>${esc(t.controls[k][1])}</kbd></div>`)
        .join('')}
    </div>`;
}

function renderAbout(t) {
  const a = t.about;
  return `${head(a.kicker, a.title)}
    <div class="about-top">
      <img class="avatar" src="${fotoUrl}" alt="${esc(t.profile.photoAlt)}" width="88" height="132" />
      <div><div class="role">${esc(a.role)}</div>
      ${a.quote ? `<blockquote>${esc(a.quote)}</blockquote>` : ''}</div>
    </div>
    ${a.paragraphs.map((p) => `<p class="lead">${esc(p)}</p>`).join('')}
    ${stats(a.stats)}
    <div class="grid2">
      ${a.principles.map(([h, d]) => `<div class="card"><h3>${esc(h)}</h3><p>${esc(d)}</p></div>`).join('')}
    </div>
    <div class="tags big">${a.chips.map((x) => `<span class="tag solid">${esc(x)}</span>`).join('')}
      <span class="tag solid">${esc(t.profile.location)}</span></div>`;
}

function renderWork(t) {
  const w = t.work;
  return `${head(w.kicker, w.title, w.subtitle)}
    <p class="lead">${esc(w.intro)}</p>
    <div class="timeline">
      ${w.items
        .map(
          (it) => `<article class="tl-item">
            <div class="tl-meta"><span class="pill">${esc(it.period)}</span><span>${esc(it.meta)}</span></div>
            <h3>${esc(it.title)}</h3>
            <div class="org">${esc(it.org)}</div>
            ${it.summary ? `<p>${esc(it.summary)}</p>` : ''}
            ${bullets(it.bullets)}
            ${tags(it.tags)}
          </article>`
        )
        .join('')}
    </div>`;
}

function renderEducation(t) {
  const e = t.education;
  return `${head(e.kicker, e.title, e.subtitle)}
    <p class="lead">${esc(e.intro)}</p>
    <div class="timeline">
      ${e.items
        .map(
          (it) => `<article class="tl-item">
            <div class="tl-meta"><span class="pill">${esc(it.period)}</span><span class="pill alt">${esc(it.badge)}</span></div>
            <h3>${esc(it.school)}</h3>
            <div class="org">${esc(it.degree)} · ${esc(it.place)}</div>
            ${bullets(it.bullets)}
          </article>`
        )
        .join('')}
    </div>
    ${
      e.extra
        ? `<h3 class="sec">${esc(e.extraTitle)}</h3><div class="grid2">${e.extra
            .map(([h, list]) => `<div class="card"><h3>${esc(h)}</h3>${bullets(list)}</div>`)
            .join('')}</div>`
        : ''
    }`;
}

function pubItem(it, t) {
  const meta = [it.kind, it.venue, it.year].filter(Boolean).map(esc).join(' · ');
  return `<li class="pub">
    <div class="pub-title">${esc(it.title)}</div>
    ${meta ? `<div class="pub-meta">${meta}</div>` : ''}
    ${it.cites ? `<span class="cite">${esc(it.cites)} ${esc(t.ui.citations)}</span>` : ''}
  </li>`;
}

function renderResearch(t, state) {
  const r = t.research;
  const i = Math.max(0, Math.min(r.tabs.length - 1, state.pubTab || 0));
  const tab = r.tabs[i];
  return `${head(r.kicker, r.title, r.subtitle)}
    <p class="lead">${esc(r.intro)}</p>
    ${stats(r.stats)}
    <div class="tabs" role="tablist">
      ${r.tabs
        .map((x, k) => `<button type="button" role="tab" aria-selected="${k === i}" class="tab ${k === i ? 'active' : ''}" data-pubtab="${k}">${esc(x.label)}</button>`)
        .join('')}
    </div>
    <p class="note">${esc(tab.note)}</p>
    <ol class="pub-list">${tab.items.map((it) => pubItem(it, t)).join('')}</ol>`;
}

function renderSkills(t) {
  const s = t.skills;
  return `${head(s.kicker, s.title, s.subtitle)}
    <p class="lead">${esc(s.intro)}</p>
    <div class="skill-table" role="table">
      <div class="skill-row skill-head" role="row"><div role="columnheader">${esc(s.colDomain)}</div><div role="columnheader">${esc(s.colTech)}</div></div>
      ${s.groups
        .map(
          ([d, items]) =>
            `<div class="skill-row" role="row"><div class="dom" role="cell">${esc(d)}</div><div role="cell">${tags(items)}</div></div>`
        )
        .join('')}
    </div>`;
}

function renderContact(t) {
  const c = t.contact;
  return `${head(c.kicker, c.title, c.subtitle)}
    <p class="lead">${esc(c.intro)}</p>
    <div class="place">📍 ${esc(t.profile.location)}</div>
    <div class="contact-list">
      ${c.items
        .map((it) =>
          it.href
            ? `<a class="contact-card" href="${esc(it.href)}" target="_blank" rel="noopener noreferrer"><span class="c-label">${esc(it.label)}</span><span class="c-value">${esc(it.value)}</span></a>`
            : `<div class="contact-card"><span class="c-label">${esc(it.label)}</span><span class="c-value">${esc(it.value)}</span></div>`
        )
        .join('')}
    </div>
    ${c.note ? `<p class="note">${esc(c.note)}</p>` : ''}`;
}

const RENDERERS = {
  yard: renderYard,
  about: renderAbout,
  work: renderWork,
  education: renderEducation,
  research: renderResearch,
  skills: renderSkills,
  contact: renderContact,
};

export function renderZone(id, t, state = {}) {
  return (RENDERERS[id] || renderYard)(t, state);
}

// Versi teks lengkap (dipakai sebagai fallback tanpa WebGL)
export function renderDirectory(t) {
  const ids = ['about', 'work', 'education', 'research', 'skills', 'contact'];
  const all = ids
    .map((id) => {
      if (id === 'research') {
        const r = t.research;
        return `<section>${head(r.kicker, r.title, r.subtitle)}${r.tabs
          .map((x) => `<h3 class="sec">${esc(x.label)}</h3><ol class="pub-list">${x.items.map((it) => pubItem(it, t)).join('')}</ol>`)
          .join('')}</section>`;
      }
      return `<section>${RENDERERS[id](t, {})}</section>`;
    })
    .join('');
  return `<h1>${esc(t.profile.name)}</h1><p class="lead">${esc(t.profile.tagline)}</p>${all}`;
}
