// The Apps Script web app: counts only.
const DATA_URL = 'https://script.google.com/macros/s/AKfycbzx-ClQp8L80fGzU1D7an1nHU4HA0lCvHaEnAPa6Z-hVwU4XY1YiiaTL30CKSb4CawsCw/exec';

const $ = id => document.getElementById(id);
const number = n => typeof n === 'string' && isNaN(n) ? n : Number(n).toLocaleString('en-IN');
const charts = {};

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

// Totals of column `value`, grouped by column `key`, largest first
function group(rows, key, value) {
  const out = new Map();
  rows.forEach(r => out.set(r[key], (out.get(r[key]) || 0) + Number(r[value])));
  return [...out].sort((a, b) => b[1] - a[1]);
}

const accent = node => getComputedStyle(node).getPropertyValue('--accent').trim() || '#2a78d6';
const shortDate = v => /^\d{4}-\d\d-\d\d$/.test(v)
  ? new Date(v + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }) : v;

function empty(id, message = 'No data yet.') {
  if (charts[id]) { charts[id].destroy(); delete charts[id]; }
  $(id).replaceChildren(el('p', message, 'empty'));
}

function table(head, rows) {
  const t = el('table');
  [head, ...rows].forEach((row, i) => {
    const tr = t.insertRow();
    row.forEach(v => {
      const isNumber = typeof v === 'number';
      tr.append(el(i ? 'td' : 'th', isNumber ? number(v) : v, isNumber ? 'num' : ''));
    });
  });
  const wrap = el('div', undefined, 'scroll');
  wrap.append(t);
  return wrap;
}

// One series per chart, with the same numbers as a table underneath
function chart(id, type, pairs, label, horizontal = false) {
  if (!pairs.length) return empty(id);
  if (charts[id]) { charts[id].destroy(); delete charts[id]; }
  const box = el('div', undefined, 'chart');
  const canvas = el('canvas');
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', label);
  box.append(canvas);
  const details = el('details');
  details.append(el('summary', 'Show as table'), table(['Name', label], pairs));
  $(id).replaceChildren(box, details);
  if (!window.Chart) { box.remove(); details.open = true; return; }
  const color = accent($(id));
  const line = type === 'line';
  const value = { beginAtZero: true, border: { display: false }, grid: { color: '#eeede9' }, ticks: { precision: 0 } };
  const category = { grid: { display: false }, ticks: { maxRotation: 0, autoSkipPadding: 12, autoSkip: !horizontal } };
  charts[id] = new Chart(canvas, {
    type,
    data: {
      labels: pairs.map(p => shortDate(p[0])),
      datasets: [{ label, data: pairs.map(p => p[1]), backgroundColor: line ? color + '1f' : color, borderColor: color,
        borderWidth: line ? 2 : 0, borderRadius: 4, maxBarThickness: 22, pointRadius: line && pairs.length < 3 ? 4 : 0,
        pointHoverRadius: 4, fill: line, cubicInterpolationMode: 'monotone' }]
    },
    options: {
      maintainAspectRatio: false,
      indexAxis: horizontal ? 'y' : 'x',
      interaction: { mode: 'index', intersect: false, axis: horizontal ? 'y' : 'x' },
      plugins: { legend: { display: false } },
      scales: horizontal ? { x: value, y: category } : { x: category, y: value }
    }
  });
}

function tiles(id, items) {
  if (!items.length) return empty(id);
  $(id).replaceChildren(...items.map(([label, value]) => {
    const tile = el('div', undefined, 'tile');
    tile.append(el('b', number(value)), el('span', label));
    return tile;
  }));
}

function easyNav({ places, events }) {
  const select = $('state');
  const states = [...new Set(places.map(r => r[0]))].sort();
  select.replaceChildren(new Option('All states', ''), ...states.map(s => new Option(s, s)));

  function draw() {
    const state = select.value;
    const p = places.filter(r => !state || r[0] === state);
    const e = events.filter(r => (!state || r[0] === state) && r[2] !== 'Ended');
    const cities = group(p.map(r => [r[1] + '|' + r[0], r[3]]), 0, 1);
    const sum = (rows, i) => rows.reduce((total, r) => total + Number(r[i]), 0);
    tiles('nav-tiles', places.length ? [['Places', sum(p, 3)], ['Cities with places', cities.length],
      ['States', new Set(p.map(r => r[0])).size], ['Current and upcoming events', sum(e, 3)]] : []);
    chart('states', 'bar', group(places, 0, 3).slice(0, 10), 'Places', true);
    // The chosen state stays highlighted so the ranking keeps its context
    if (charts.states) {
      charts.states.data.datasets[0].backgroundColor =
        charts.states.data.labels.map(s => !state || s === state ? accent($('states')) : '#d5d8de');
      charts.states.update();
    }
    if (cities.length) {
      $('cities').replaceChildren(table(['City', 'State', 'Places'],
        cities.slice(0, 8).map(([key, n]) => [...key.split('|'), n])));
    } else empty('cities');
    chart('events', 'bar', group(e, 1, 3), 'Events', true);
  }
  select.onchange = draw;
  draw();
}

function youtube({ summary, days, videos } = { summary: [], days: [], videos: [] }) {
  if (summary.length) {
    const [, , views, minutes, seconds, percentage] = summary[0];
    const duration = Math.floor(seconds / 60) + ':' + String(Math.round(seconds % 60)).padStart(2, '0');
    tiles('yt-tiles', [['Views, last 90 days', views], ['Watch time (hours)', Math.round(minutes / 6) / 10],
      ['Average viewed (%)', Math.round(percentage * 10) / 10], ['Average view duration', duration]]);
  } else empty('yt-tiles', 'YouTube numbers are not connected yet.');
  chart('yt-days', 'line', days.map(r => [r[0], Number(r[1])]), 'Views');
  if (videos.length) {
    $('yt-videos').replaceChildren(table(['Video', 'Views', 'Watch hours', 'Viewed %'],
      videos.map(r => [r[0], Number(r[1]), Math.round(r[2] / 6) / 10, Math.round(r[3] * 10) / 10])));
  } else empty('yt-videos');
}

function easyFeed({ totals, months }) {
  const names = ['Registered users', 'Installs', 'Installs active in 30 days'];
  const sum = i => months.reduce((total, r) => total + Number(r[i]), 0);
  tiles('feed-tiles', [
    ...(months.length ? [['Media faded', sum(2)], ['Ads hidden', sum(3)]] : []),
    ...names.filter(n => totals[n]).map(n => [n, totals[n].value])
  ]);
  const byMonth = i => months.map(r => [String(r[0]).slice(0, 7), Number(r[i])]);
  chart('faded', 'bar', byMonth(2), 'Media faded');
  chart('ads', 'bar', byMonth(3), 'Ads hidden');
  chart('browsers', 'bar', Object.keys(totals).filter(k => k.startsWith('Installs on '))
    .map(k => [k.replace('Installs on ', ''), Number(totals[k].value)])
    .sort((a, b) => b[1] - a[1]), 'Installs', true);
}

function easySpace({ totals, days }) {
  tiles('space-tiles', Object.entries(totals).map(([name, t]) => [name, t.value]));
  chart('people', 'line', days.map(r => [r[0], Number(r[1])]), 'People');
}

const SITES = { nav: 'easynavapp.com', feed: 'feed.easynavapp.com', space: 'space.easynavapp.com' };

// The website part of a product's tab. Rows end with the site they belong to.
function website(key, { sites = [], days = [], sources = [], screens = [], actions = [] } = {}) {
  const host = SITES[key];
  const mine = rows => rows.filter(r => r[2] === host);
  const names = { site_download_clicked: 'App download clicks', site_webapp_opened: 'Web app opens' };
  const site = sites.find(r => r[0] === host);
  $(key + '-web').hidden = !site;
  if (!site) return empty(key + '-web-tiles', 'No visits recorded yet.');
  tiles(key + '-web-tiles', [['Views', site[1]], ['Visitors', site[2]], ['Visits', site[3]],
    ...mine(actions).filter(a => names[a[0]]).map(a => [names[a[0]], a[1]])]);
  chart(key + '-web-days', 'line', mine(days).map(r => [r[0], Number(r[1])]), 'Views');
  chart(key + '-web-sources', 'bar', mine(sources).filter(r => r[0] !== 'localhost').slice(0, 6)
    .map(r => [r[0] === '$direct' ? 'Direct' : r[0], Number(r[1])]), 'Views', true);
  chart(key + '-web-screens', 'bar', mine(screens).map(r => [r[0], Number(r[1])]), 'Views', true);
}

// A calendar like the GitHub profile: one column per week, darker means more
function calendar(id, rows) {
  if (!rows.length) return empty(id);
  const max = Math.max(1, ...rows.map(r => Number(r[1])));
  const grid = el('div', undefined, 'calendar');
  grid.setAttribute('role', 'img');
  const total = rows.reduce((sum, r) => sum + Number(r[1]), 0);
  grid.setAttribute('aria-label', number(total) + ' contributions in the last year');
  rows.forEach(([date, count], i) => {
    const day = el('i', undefined, 'level' + Math.ceil(Number(count) / max * 4));
    day.title = date + ': ' + number(Number(count));
    if (!i) day.style.gridRowStart = new Date(date + 'T00:00:00Z').getUTCDay() + 1;
    grid.append(day);
  });
  const wrap = el('div', undefined, 'scroll');
  wrap.append(grid);
  const details = el('details');
  details.append(el('summary', 'Show by month'),
    table(['Month', 'Contributions'], group(rows.map(r => [r[0].slice(0, 7), r[1]]), 0, 1).sort((a, b) => a[0].localeCompare(b[0]))));
  $(id).replaceChildren(el('p', number(total) + ' contributions'), wrap, details);
  wrap.scrollLeft = wrap.scrollWidth; // on a phone, start at the latest weeks
}

function github({ repos, traffic, contributions = [] }) {
  calendar('contributions', contributions);
  if (repos.length) {
    $('repos').replaceChildren(table(['Repository', 'Language', 'Last push'],
      repos.map(r => [r[0], r[1], r[4]])));
  } else empty('repos');
  const byDay = i => group(traffic, 0, i).sort((a, b) => a[0].localeCompare(b[0]));
  chart('views', 'line', byDay(2), 'Views');
}

// A small trend line for an overview card
function spark(values) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 100 30');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  if (new Set(values).size > 1) { // a flat line says nothing
    const max = Math.max(1, ...values);
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', values.map((v, i) => (i ? 'L' : 'M') + (i / (values.length - 1) * 100) + ' ' + (28 - v / max * 26)).join(' '));
    svg.append(path);
  }
  return svg;
}

function overview(d) {
  const sum = (rows, i) => rows.reduce((total, r) => total + Number(r[i]), 0);
  const total = (totals, name) => totals[name] ? totals[name].value : 0;
  const youtubeData = d.youtube || { summary: [], days: [] };
  const visits = host => ((d.web || {}).days || []).filter(r => r[2] === host).map(r => Number(r[1]));
  const gitDays = d.github.contributions || [];
  const weeks = [];
  gitDays.forEach((r, i) => { weeks[Math.floor(i / 7)] = (weeks[Math.floor(i / 7)] || 0) + Number(r[1]); });
  const yt = youtubeData.summary[0];
  const cards = [
    ['nav', 'Easy Nav', [['Places', sum(d.easyNav.places, 3)], ['States', new Set(d.easyNav.places.map(r => r[0])).size],
      ['Events', sum(d.easyNav.events.filter(r => r[2] !== 'Ended'), 3)]], (d.easyNav.appDays || []).map(r => Number(r[1])), 'App users by day'],
    ['feed', 'Easy Feed', [['Media faded', sum(d.easyFeed.months, 2)], ['Ads hidden', sum(d.easyFeed.months, 3)],
      ['Installs', total(d.easyFeed.totals, 'Installs')]], visits(SITES.feed), 'Website views by day'],
    ['space', 'Easy Space', [['Users', total(d.easySpace.totals, 'Registered users')], ['Tasks', total(d.easySpace.totals, 'Tasks')],
      ['Routines', total(d.easySpace.totals, 'Routines')]], visits(SITES.space), 'Website views by day'],
    ['console', 'Anand Console', yt ? [['Views, 90 days', yt[2]], ['Watch hours', Math.round(yt[3] / 60)]] : [], youtubeData.days.map(r => Number(r[1])), 'Video views by day'],
    ['github', 'GitHub', [['Contributions, 1 year', sum(gitDays, 1)], ['Public repos', d.github.repos.length]], weeks.slice(-16), 'Contributions by week']
  ];
  $('overview').replaceChildren(...cards.map(([key, name, figures, trend, caption]) => {
    const card = el('a', undefined, 'card');
    card.href = '#' + key;
    card.dataset.panel = key;
    const title = el('h2');
    title.append(document.querySelector('nav [data-tab="' + key + '"] img').cloneNode(), name);
    const list = el('div', undefined, 'figures');
    list.append(...figures.map(([label, value]) => {
      const figure = el('div');
      figure.append(el('b', number(value)), el('span', label));
      return figure;
    }));
    if (!figures.length) list.append(el('span', 'No data yet.'));
    const line = spark(trend);
    card.append(title, list, line, el('small', line.hasChildNodes() ? caption : caption + ': not enough data yet'));
    return card;
  }));
}

// One section at a time; the address keeps the choice, so a tab can be linked to
function showTab() {
  const tabs = [...document.querySelectorAll('nav a')];
  const key = tabs.some(t => t.dataset.tab === location.hash.slice(1)) ? location.hash.slice(1) : 'overview';
  tabs.forEach(t => t.toggleAttribute('aria-current', t.dataset.tab === key));
  document.querySelectorAll('main > section').forEach(s => { s.hidden = s.dataset.panel !== key; });
  window.scrollTo(0, 0);
}
addEventListener('hashchange', showTab);
showTab();

function render(data) {
  $('main').hidden = false; // charts need a visible box to size themselves
  $('status').hidden = true;
  $('updated').textContent = data.updated ? 'Updated daily · last updated ' + data.updated : 'Updated daily';
  const state = $('state').value;
  easyNav(data.easyNav);
  if (state) { $('state').value = state; $('state').onchange(); } // keep the chosen state
  youtube(data.youtube);
  easyFeed(data.easyFeed);
  easySpace(data.easySpace);
  Object.keys(SITES).forEach(key => website(key, data.web));
  chart('app-days', 'line', (data.easyNav.appDays || []).map(r => [r[0], Number(r[1])]), 'Users');
  github(data.github);
  overview(data);
}

// The live address takes several seconds, so a saved copy is shown first
async function load() {
  let shown = false;
  for (const url of ['data.json', DATA_URL]) {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error('HTTP ' + response.status);
      render(await response.json());
      shown = true;
    } catch (error) {
      console.error(error);
    }
  }
  if (!shown) {
    $('main').hidden = true;
    $('status').textContent = 'Data not loaded. Please try again later.';
  }
}
load();
