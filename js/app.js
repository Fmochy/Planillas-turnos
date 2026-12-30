(function () {
  'use strict';
  const E = window.Engine;
  const KEY = 'planillas-turnos-v1';
  const SEEN_KEY = 'planillas-turnos-archivo'; // identificador del último archivo .html con datos abierto aquí
  const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  const WD = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const el = (tag, attrs, ...kids) => {
    const n = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      if (k === 'class') n.className = attrs[k];
      else if (k === 'text') n.textContent = attrs[k];
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== false && attrs[k] != null) n.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
    }
    kids.flat().forEach((c) => c != null && n.append(c));
    return n;
  };

  // ---------- Estado ----------
  const defaults = () => ({
    people: [], history: {}, overrides: {}, holidays: [], genStart: null,
    settings: { t4Target: { M: 3, T: 2, N: 2 }, hoursPerShift: 8, guardLetters: ['M', 'C'], vacQuota: 23, maxVac: { M: 3, T: 2, N: 2 } },
    view: null, sourceMonths: [], holidaysVersion: HOLIDAYS_VERSION, quotaVersion: 2, startVersion: 2, coordVersion: 3,
  });
  // Festivos oficiales de la Comunidad de Madrid (regionales + locales de Madrid capital).
  // 2027: Decreto 82/2026 (BOCM 01/10/2026); locales: San Isidro y la Almudena.
  const MADRID_HOLIDAYS = {
    2027: ['01-01', '01-06', '03-19', '03-25', '03-26', '05-01', '05-15', '08-16', '10-12', '11-01', '11-09', '12-06', '12-08', '12-25'],
  };
  const HOLIDAYS_VERSION = 2;
  function madridList() { return Object.entries(MADRID_HOLIDAYS).flatMap(([y, ds]) => ds.map((d) => `${y}-${d}`)); }
  function migrate(s) {
    if ((s.holidaysVersion || 1) < HOLIDAYS_VERSION) {
      const years = Object.keys(MADRID_HOLIDAYS);
      // Los años con calendario oficial se sustituyen enteros; el resto se conserva
      s.holidays = [...new Set([...(s.holidays || []).filter((h) => !years.includes(h.slice(0, 4))), ...madridList()])].sort();
      s.holidaysVersion = HOLIDAYS_VERSION;
    }
    // El cupo por defecto pasó de 22 a 23 días (cupo real de la plantilla)
    // Fechas de alta deducidas del historial ya importado (primer día con datos)
    if ((s.startVersion || 1) < 2) {
      let min = Infinity;
      for (const pid in s.history || {}) for (const iso in s.history[pid]) min = Math.min(min, E.dnOfIso(iso));
      (s.people || []).forEach((p) => {
        if (p.startDate || !s.history || !s.history[p.id]) return;
        const isos = Object.keys(s.history[p.id]).sort();
        if (isos.length && E.dnOfIso(isos[0]) > min + 9) p.startDate = isos[0];
      });
      s.startVersion = 2;
    }
    if ((s.quotaVersion || 1) < 2) { if (s.settings.vacQuota == null || s.settings.vacQuota === 22) s.settings.vacQuota = 23; s.quotaVersion = 2; }
    // Coordinadores (L-V de mañana)
    if ((s.coordVersion || 1) < 2) {
      if (Array.isArray(s.people) && s.people.length && !s.people.some((p) => p.group === 'C')) {
        const g = (s.settings && s.settings.guardLetters) || ['M', 'C'];
        [['moises-lopez', 'Moisés López', g[0]], ['carlos-briones', 'Carlos Briones', g[1]]].forEach(([id, name, gl]) => {
          if (!s.people.some((p) => p.id === id)) s.people.push({ id, name, group: 'C', type: 'lv', phase: 0, fixedCode: 'M2', guardLetter: gl, fixedTerminal: '', active: true });
        });
      }
      s.coordVersion = 2;
    }
    // Los coordinadores pasan a ir siempre en M2 (sin alternar con la guardia)
    if ((s.coordVersion || 1) < 3) {
      (s.people || []).forEach((p) => { if (p.group === 'C' && p.fixedCode === 'GUARD') p.fixedCode = 'M2'; });
      s.coordVersion = 3;
    }
    return s;
  }
  let state = load();
  function load() {
    try {
      // Si no hay nada guardado, se usan los datos incluidos en el archivo (versión de un solo archivo con datos)
      // Los archivos .html abiertos en local comparten el almacenamiento del navegador: gana el más reciente
      let raw = null;
      try { raw = localStorage.getItem(KEY); } catch (e) { /* sin almacenamiento */ }
      // Cada archivo descargado lleva un identificador: la primera vez que se abre se cargan SUS datos;
      // las siguientes veces, lo guardado en el navegador (con los cambios hechos desde entonces).
      const pre = window.PRELOADED_STATE;
      if (pre) {
        const id = pre.exportId || ('x' + JSON.stringify(pre).length);
        let seen = null; try { seen = localStorage.getItem(SEEN_KEY); } catch (e) { /* nada */ }
        if (!raw) raw = JSON.stringify(pre);
        else if (seen !== id) {
          let st = {}; try { st = JSON.parse(raw); } catch (e) { /* nada */ }
          const when = (t) => (t ? new Date(t).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' }) : 'fecha desconocida');
          // Solo se pregunta si lo del navegador se cambió después de crear este archivo
          const keepStored = st.savedAt && pre.exportedAt && st.savedAt > pre.exportedAt &&
            !confirm(`Este archivo trae los datos del ${when(pre.exportedAt)}.\nEn este navegador hay otros datos más recientes (${when(st.savedAt)}).\n\nAceptar = usar los datos de ESTE ARCHIVO\nCancelar = seguir con los del navegador`);
          if (!keepStored) raw = JSON.stringify(pre);
        }
        try { localStorage.setItem(SEEN_KEY, id); } catch (e) { /* nada */ }
      }
      if (raw) {
        const s = JSON.parse(raw); const d = defaults();
        const st = migrate({ ...d, holidaysVersion: 1, quotaVersion: 1, startVersion: 1, coordVersion: 1, ...s, settings: { ...d.settings, ...s.settings, t4Target: { ...d.settings.t4Target, ...(s.settings || {}).t4Target }, maxVac: { ...d.settings.maxVac, ...(s.settings || {}).maxVac } } });
        try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* sin almacenamiento */ }
        return st;
      }
    } catch (e) { /* sin almacenamiento */ }
    return defaults();
  }
  // Deshacer / rehacer: se guarda una copia de los datos antes de cada cambio (el mes que se está viendo no cuenta)
  const UNDO_MAX = 30;
  const undoStack = [], redoStack = [];
  const snap = () => JSON.stringify({ ...state, view: undefined, savedAt: undefined, exportedAt: undefined, exportId: undefined });
  let lastSnap = snap();
  function writeStore() { state.savedAt = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { toast('No se pudo guardar en este navegador'); } }
  function save() {
    const now = snap();
    if (lastSnap != null && now !== lastSnap) {
      undoStack.push(lastSnap); if (undoStack.length > UNDO_MAX) undoStack.shift();
      redoStack.length = 0;
    }
    lastSnap = now;
    writeStore(); updateUndo();
  }
  function updateUndo() {
    const u = document.getElementById('undoBtn'), r = document.getElementById('redoBtn');
    if (u) u.disabled = !undoStack.length;
    if (r) r.disabled = !redoStack.length;
  }
  function stepHistory(from, to, msg) {
    if (!from.length) return;
    to.push(lastSnap);
    const view = state.view;
    state = JSON.parse(from.pop());
    state.view = view;
    lastSnap = snap();
    writeStore(); updateUndo();
    if (typeof closePicker === 'function') closePicker();
    render(); toast(msg);
  }
  const undo = () => stepHistory(undoStack, redoStack, 'Cambio deshecho');
  const redo = () => stepHistory(redoStack, undoStack, 'Cambio rehecho');

  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.add('hidden'), 3200);
  }

  // Mes visible
  function currentView() {
    if (state.view) return state.view;
    if (state.genStart != null) { const f = E.fromDn(state.genStart); return { y: f.y, m: f.m }; }
    const t = new Date(); return { y: t.getFullYear(), m: t.getMonth() };
  }
  function setView(y, m) { const d = new Date(Date.UTC(y, m, 1)); state.view = { y: d.getUTCFullYear(), m: d.getUTCMonth() }; save(); render(); }

  // Si no hay historial importado, el cuadrante se genera desde el primer mes que se mire
  function ensureGenStart(y, m) {
    if (state.genStart == null) { state.genStart = E.dn(y, m, 1); save(); }
  }
  function schedule(untilDn) { return E.compute(state, untilDn); }

  // ---------- Render principal ----------
  let tab = 'cuadrante';
  function render() {
    const empty = state.people.length === 0;
    $('#view-onboarding').classList.toggle('hidden', !empty);
    $('#tabs').classList.toggle('hidden', empty);
    $('#monthNav').classList.toggle('invisible', empty);
    $$('.actions button').forEach((b) => { if (!b.closest('.undo-group')) b.disabled = empty; });
    updateUndo();
    $$('main > .view:not(#view-onboarding)').forEach((v) => v.classList.add('hidden'));
    $$('#tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    if (empty) return;
    const { y, m } = currentView();
    if (!$('#monthSel').options.length) MONTHS.forEach((n, i) => $('#monthSel').append(el('option', { value: i, text: n })));
    $('#monthSel').value = m; $('#yearSel').value = y;
    $('#view-' + tab).classList.remove('hidden');
    if (tab === 'cuadrante') { renderFilter(); if (personFilter && personMode === 'anio') renderPersonYear(y); else renderGrid(y, m); }
    if (tab === 'resumen') renderSummary(y);
    if (tab === 'personal') renderStaff(y, m);
    if (tab === 'ausencias') renderAbsences(y, m);
    if (tab === 'ajustes') renderSettings();
  }

  function cellClass(code) {
    if (!code) return '';
    if (code === 'MT4' || code === 'MT2') return 'c-mt';
    if (E.isShift(code)) return 'c-t' + E.terminalOf(code);
    return 'c-' + code.toLowerCase();
  }

  function renderLegend() {
    const items = [['M2', 'Terminal 2', 'c-t2'], ['M4', 'Terminal 4', 'c-t4'], ['MT4', 'Mañana-tarde T4', 'c-mt'],
      ['V', 'Vacaciones', 'c-v'], ['VA', 'Vacaciones del año anterior', 'c-va'], ['B', 'Baja', 'c-b'], ['P', 'Permiso', 'c-p'], ['FI', 'Falta injustificada', 'c-fi']];
    if (state.people.some((p) => p.group === 'C')) items.push(['TT', 'Teletrabajo (coordinadores)', 'c-tt']);
    $('#legend').replaceChildren(...items.map(([c, t, k]) => el('span', { class: 'lg' }, el('i', { class: 'sw ' + k, text: c }), t)),
      el('span', { class: 'lg' }, el('i', { class: 'sw we', text: '' }), 'Fin de semana o festivo'));
  }

  function renderGrid(y, m) {
    ensureGenStart(y, m);
    renderLegend();
    const nd = E.daysInMonth(y, m);
    const start = E.dn(y, m, 1);
    const days = Array.from({ length: nd }, (_, i) => start + i);
    const sched = schedule(start + nd - 1);
    const hol = new Set(state.holidays);
    const active = state.people.filter((p) => p.active !== false && E.inStaff(p, E.isoOf(days[0]), E.isoOf(days[days.length - 1])));
    const t4t = state.settings.t4Target;
    const today = E.dn(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());

    const dayClass = (n) => [E.weekday(n) >= 5 || hol.has(E.isoOf(n)) ? 'we' : '', n === today ? 'today' : ''].join(' ');
    const thead = el('thead', null,
      el('tr', null, el('th', { class: 'name corner', text: `${MONTHS[m]} ${y}` }),
        days.map((n, i) => el('th', { class: 'day ' + dayClass(n) }, el('div', { class: 'dnum', text: i + 1 }), el('div', { class: 'dwd', text: WD[E.weekday(n)] }))),
        ['HT', 'Horas', 'V', 'B', 'T4'].map((h) => el('th', { class: 'sum', text: h, title: { HT: 'Días trabajados + bajas', T4: 'Días en terminal 4' }[h] || '' }))));
    const tbody = el('tbody');
    const only = personFilter ? active.find((p) => p.id === personFilter) : null;
    $('#grid').className = 'grid' + (only ? ' single' : '');
    // Guardias: encima de la sección de coordinadores
    let guardDone = false;
    const addGuard = () => {
      guardDone = true;
      const gtr = el('tr', { class: 'guard' }, el('th', { class: 'name', text: 'GUARDIAS' }));
      days.forEach((n) => { const l = E.guardLetter(state.settings, n); gtr.append(el('td', { class: 'g ' + (l === state.settings.guardLetters[0] ? 'ga' : 'gb'), text: l })); });
      gtr.append(el('td', { colspan: 5 }));
      tbody.append(gtr);
    };
    for (const g of E.SECTIONS) {
      if (g === 'C') addGuard();
      if (only && only.group !== g) continue;
      tbody.append(el('tr', { class: 'section s-' + g }, el('th', { class: 'name', text: E.GROUP_NAMES[g] }), el('td', { colspan: nd }), el('td', { class: 'sum', colspan: 5 })));
      const members = active.filter((p) => p.group === g && (!only || p === only));
      if (!members.length) tbody.append(el('tr', null, el('th', { class: 'name muted', text: 'Sin personal' }), el('td', { colspan: nd }), el('td', { class: 'sum', colspan: 5 })));
      for (const p of members) {
        const tr = el('tr', { class: p.type === 'lv' ? 'lv' : '' }, el('th', { class: 'name', title: p.type === 'lv' ? 'Lunes a viernes' : '6-3' },
          el('span', { text: p.name }), p.type === 'lv' ? el('small', { class: 'tag', text: 'L-V' }) : null));
        days.forEach((n) => {
          const iso = E.isoOf(n);
          const code = sched.code(p.id, n);
          const ov = state.overrides[p.id] && state.overrides[p.id][iso] != null;
          tr.append(el('td', {
            class: `cell ${cellClass(code)} ${dayClass(n)} ${ov ? 'ov' : ''}`, text: code, 'data-pid': p.id, 'data-n': n, tabindex: 0,
          }));
        });
        const s = E.personSummary(sched, p.id, days, state.settings.hoursPerShift);
        [s.ht, s.horas, s.vTot, s.b, s.t4].forEach((v) => tr.append(el('td', { class: 'sum', text: v })));
        tbody.append(tr);
      }
    }
    if (!guardDone) addGuard();
    if (only) { $('#grid').replaceChildren(thead, tbody); return; }
    // Totales
    const totals = days.map((n) => E.dayTotals(sched, active, n));
    const tline = (label, fn, cls, warnFn) => {
      const tr = el('tr', { class: 'tot ' + (cls || '') }, el('th', { class: 'name', text: label }));
      totals.forEach((t, i) => tr.append(el('td', { class: (warnFn && warnFn(t, days[i]) ? 'warn ' : '') + dayClass(days[i]), text: fn(t) })));
      tr.append(el('td', { colspan: 5 }));
      tbody.append(tr);
    };
    tbody.append(el('tr', { class: 'spacer' }, el('td', { colspan: nd + 6 })));
    tline('Mañana', (t) => t.M);
    tline('Tarde', (t) => t.T);
    tline('Noche', (t) => t.N);
    tline('Terminal T2', (t) => t.T2, 'sep');
    tline('Terminal T4', (t) => t.T4);
    // En rojo si algún turno tiene más gente en T4 que en T2
    tline('M4 / T4 / N4', (t) => `${t.M4}·${t.T4s}·${t.N4}`, 'mini', (t) => t.M4 > t.M2 || t.T4s > t.T2s || t.N4 > t.N2);
    tline('Total técnicos', (t) => t.total, 'sep strong');
    // Personas de vacaciones a la vez por turno
    const mv = state.settings.maxVac;
    const vacs = days.map((n) => vacCount(sched, active, n));
    const vtr = el('tr', { class: 'tot mini' }, el('th', { class: 'name', text: 'Vacaciones M / T / N', title: 'En rojo: se supera el máximo de Ajustes' }));
    vacs.forEach((v, i) => tr2(vtr, `${v.M}·${v.T}·${v.N}`, (v.M > mv.M || v.T > mv.T || v.N > mv.N ? 'warn ' : '') + dayClass(days[i])));
    vtr.append(el('td', { colspan: 5 }));
    tbody.append(vtr);
    $('#grid').replaceChildren(thead, tbody);
  }

  const tr2 = (tr, text, cls) => tr.append(el('td', { class: cls, text }));
  function vacCount(sched, people, n) {
    const c = { M: 0, T: 0, N: 0 };
    for (const p of people) if (E.isVac(sched.code(p.id, n))) c[p.group]++;
    return c;
  }

  // ---------- Ver una persona ----------
  let personFilter = '';
  let personMode = 'mes';
  function renderFilter() {
    const sel = $('#personFilter');
    const [fy, fm] = [+$('#yearSel').value, +$('#monthSel').value];
    const mFrom = E.isoOf(E.dn(fy, fm, 1)), mTo = E.isoOf(E.dn(fy, fm, E.daysInMonth(fy, fm)));
    const active = state.people.filter((p) => p.active !== false && (p.id === personFilter || E.inStaff(p, mFrom, mTo)));
    if (personFilter && !active.some((p) => p.id === personFilter)) personFilter = '';
    sel.replaceChildren(el('option', { value: '', text: 'Todo el personal' }),
      ...E.SECTIONS.map((g) => el('optgroup', { label: E.GROUP_NAMES[g] }, active.filter((p) => p.group === g).map((p) => el('option', { value: p.id, text: p.name })))));
    sel.value = personFilter;
    $('#personMode').classList.toggle('hidden', !personFilter);
    $$('#personMode button').forEach((b) => b.classList.toggle('active', b.dataset.mode === personMode));
    const p = active.find((x) => x.id === personFilter);
    $('#personInfo').textContent = p ? (p.group === 'C' ? `Coordinador · L-V de mañana · guardia ${p.guardLetter || ''}` : p.type === 'lv' ? `Lunes a viernes · ${p.fixedCode}` : `6-3 · ${E.GROUP_NAMES[p.group].toLowerCase()}`) : '';
  }
  $('#personFilter').addEventListener('change', (e) => { personFilter = e.target.value; render(); });
  $('#personMode').addEventListener('click', (e) => { const b = e.target.closest('button[data-mode]'); if (b) { personMode = b.dataset.mode; render(); } });

  function renderPersonYear(y) {
    renderLegend();
    const p = state.people.find((x) => x.id === personFilter);
    ensureGenStart(y, 0);
    const sched = schedule(E.dn(y, 11, 31));
    const hol = new Set(state.holidays);
    const thead = el('thead', null, el('tr', null, el('th', { class: 'name corner', text: `${p.name} · ${y}` }),
      Array.from({ length: 31 }, (_, i) => el('th', { class: 'day' }, el('div', { class: 'dnum', text: i + 1 }))),
      ['Trab.', 'Horas', 'V', 'B', 'P', 'FI', 'T4'].map((h) => el('th', { class: 'sum', text: h }))));
    const tbody = el('tbody');
    const keys = ['work', 'horasTrab', 'vTot', 'b', 'p', 'fi', 't4'];
    const tot = Object.fromEntries(keys.map((k) => [k, 0]));
    for (let m = 0; m < 12; m++) {
      const nd = E.daysInMonth(y, m);
      const tr = el('tr', null, el('th', { class: 'name', text: MONTHS[m] }));
      const days = [];
      for (let d = 1; d <= 31; d++) {
        if (d > nd) { tr.append(el('td', { class: 'na' })); continue; }
        const n = E.dn(y, m, d); days.push(n);
        const code = sched.code(p.id, n);
        const we = E.weekday(n) >= 5 || hol.has(E.isoOf(n));
        const ov = state.overrides[p.id] && state.overrides[p.id][E.isoOf(n)] != null;
        tr.append(el('td', { class: `cell ${cellClass(code)} ${we ? 'we' : ''} ${ov ? 'ov' : ''}`, text: code, 'data-pid': p.id, 'data-n': n, tabindex: 0, title: `${WD[E.weekday(n)]} ${d}/${m + 1}` }));
      }
      const s = E.personSummary(sched, p.id, days, state.settings.hoursPerShift, hol);
      keys.forEach((k) => { tot[k] += s[k]; tr.append(el('td', { class: 'sum', text: s[k] })); });
      tbody.append(tr);
    }
    tbody.append(el('tr', { class: 'tot strong sep' }, el('th', { class: 'name', text: 'Total' }), el('td', { colspan: 31 }),
      keys.map((k) => el('td', { class: 'sum', text: tot[k] }))));
    $('#grid').className = 'grid pyear';
    $('#grid').replaceChildren(thead, tbody);
  }

  // ---------- Resumen anual ----------
  // Vacaciones del año editables: se guarda la diferencia con lo calculado, así lo que se marque después en el cuadrante sigue sumando
  function vacInput(r, y) {
    const parts = [`Calculado del cuadrante: ${r.vacCalc}`];
    if (r.vaNext) parts.push(`(${r.s.v} V en ${y} + ${r.vaNext} VA en ${y + 1})`);
    if (r.adj) parts.push(`Ajuste a mano: ${r.adj > 0 ? '+' : ''}${r.adj}`);
    parts.push('Escribe el total real para corregirlo; déjalo vacío para volver a lo calculado.');
    const inp = el('input', { type: 'number', min: 0, max: 99, value: r.vac, class: 'qin' + (r.adj ? ' custom' : ''), title: parts.join('\n'), 'aria-label': `Vacaciones de ${r.p.name} en ${y}` });
    inp.addEventListener('change', () => {
      const v = parseInt(inp.value, 10);
      state.vacAdjust = state.vacAdjust || {};
      const ya = (state.vacAdjust[y] = state.vacAdjust[y] || {});
      if (!Number.isFinite(v) || v === r.vacCalc) delete ya[r.p.id]; else ya[r.p.id] = v - r.vacCalc;
      if (!Object.keys(ya).length) delete state.vacAdjust[y];
      save(); renderSummary(y);
      toast(Number.isFinite(v) && v !== r.vacCalc ? `Vacaciones de ${r.p.name} en ${y}: ${v} (ajuste ${v - r.vacCalc > 0 ? '+' : ''}${v - r.vacCalc})` : `Vacaciones de ${r.p.name}: vuelve a lo calculado (${r.vacCalc})`);
    });
    const notes = [];
    if (r.vaNext) notes.push(`${r.vaNext} VA en ${y + 1}`);
    if (r.adj) notes.push(`${r.adj > 0 ? '+' : ''}${r.adj} a mano`);
    return el('span', null, inp, notes.length ? el('small', { class: 'prop', text: ` ${notes.join(' · ')}` }) : null);
  }
  function renderSummary(y) {
    ensureGenStart(y, 0);
    const sched = schedule(E.dn(y + 1, 11, 31)); // incluye el año siguiente por las VA
    const days = []; for (let n = E.dn(y, 0, 1); n <= E.dn(y, 11, 31); n++) days.push(n);
    const active = state.people.filter((p) => p.active !== false && E.inStaff(p, `${y}-01-01`, `${y}-12-31`));
    const quotaDef = state.settings.vacQuota;
    $('#sumTitle').textContent = `Resumen anual ${y}`;
    $('#vacQuota').value = quotaDef;
    // Desde cuándo hay datos
    let first = state.genStart;
    for (const pid in state.history) for (const iso in state.history[pid]) first = Math.min(first, E.dnOfIso(iso));
    const missing = first > E.dn(y, 0, 1);
    $('#sumNoteBox').classList.toggle('hidden', !missing);
    $('#sumNote').textContent = missing ? `Solo hay datos desde el ${fmt(first)}, así que lo anterior (vacaciones, bajas, horas…) no se cuenta. Si tu Excel tiene los meses anteriores de ${y}, vuelve a importarlo y se cargará el año completo; lo marcado en la web después del Excel se conserva.` : '';
    const rows = E.yearSummary(state, sched, y);
    const cols = [
      ['Persona', ''], ['Días trab.', 'Días trabajados'], ['Horas trab.', 'Horas realmente trabajadas'],
      ['Horas cómputo', 'Como en el Excel: días trabajados + bajas, por las horas del turno'],
      ['Vacaciones', `Vacaciones que cuentan para ${y}: las V de ${y} más las VA disfrutadas en ${y + 1}. Se puede corregir a mano.`], ['Cupo', 'Días de vacaciones al año'], ['Quedan', 'Vacaciones pendientes'],
      [`VA de ${y - 1}`, `Vacaciones disfrutadas en ${y} que cuentan para ${y - 1} (VA); no gastan cupo de ${y}`], ['Bajas', 'Días de baja (B)'], ['Permisos', 'Días de permiso (P)'], ['Faltas', 'Faltas injustificadas (FI)'], ['Teletrab.', 'Días de teletrabajo (TT), incluidos en días trabajados'],
      ['Finde / fest.', 'Días trabajados en sábado, domingo o festivo'], ['Días T4', ''], ['% T4', ''], ['', ''],
    ];
    const head = el('thead', null, el('tr', null, cols.map(([h, t]) => el('th', { text: h, title: t || null }))));
    const totals = { work: 0, horasTrab: 0, horas: 0, v: 0, va: 0, b: 0, p: 0, fi: 0, tt: 0, fest: 0, t4: 0 };
    rows.forEach((r) => Object.keys(totals).forEach((k) => { totals[k] += k === 'v' ? r.vac : r.s[k]; }));
    const body = el('tbody');
    for (const g of E.SECTIONS) {
      const gr = rows.filter((r) => r.p.group === g);
      if (!gr.length) continue;
      const rot = gr.filter((r) => r.p.type === 'rot' && r.s.work > 0);
      const avg = rot.length ? rot.reduce((a, r) => a + r.pct, 0) / rot.length : 0;
      body.append(el('tr', { class: 'section s-' + g }, el('th', { colspan: cols.length, text: `${E.GROUP_NAMES[g]}${rot.length ? ` · media T4 ${avg.toFixed(0)} %` : ''}` })));
      gr.forEach((r) => {
        const { quota, left } = r;
        const qi = el('input', { type: 'number', min: 0, max: 60, value: r.quotaBase, class: 'qin' + (r.p.vacQuota != null ? ' custom' : ''), 'aria-label': `Cupo de ${r.p.name}` });
        qi.addEventListener('change', () => {
          const v = parseInt(qi.value, 10);
          if (!Number.isFinite(v) || v === quotaDef) delete r.p.vacQuota; else r.p.vacQuota = v;
          save(); renderSummary(y);
        });
        const isLv = r.p.type === 'lv';
        const off = !isLv && Math.abs(r.pct - avg) > 10;
        const bar = el('span', { class: 'bar' }, el('i', { style: `width:${Math.min(100, r.pct).toFixed(0)}%` }));
        body.append(el('tr', null,
          el('td', null, r.p.name, isLv ? el('small', { class: 'tag', text: 'L-V' }) : null,
            r.joined != null ? el('small', { class: 'tag alta', text: `alta ${fmt(r.joined)}`, title: 'Empezó este año: el cupo de vacaciones es proporcional' }) : null,
            r.ended != null ? el('small', { class: 'tag fin', text: `fin ${fmt(r.ended)}`, title: 'Terminó este año: el cupo de vacaciones es proporcional' }) : null),
          el('td', { class: 'num', text: r.s.work }),
          el('td', { class: 'num', text: r.s.horasTrab }),
          el('td', { class: 'num muted', text: r.s.horas }),
          el('td', { class: 'nowrap' }, vacInput(r, y)),
          el('td', { class: 'nowrap' }, qi, r.joined != null || r.ended != null ? el('small', { class: 'prop', text: `→ ${quota}`, title: 'Proporcional al tiempo en plantilla' }) : null),
          el('td', { class: 'num ' + (left < 0 ? 'neg' : left <= 3 ? 'low' : ''), text: left }),
          el('td', { class: 'num muted', text: r.s.va || '' }),
          el('td', { class: 'num', text: r.s.b }),
          el('td', { class: 'num', text: r.s.p }),
          el('td', { class: 'num', text: r.s.fi }),
          el('td', { class: 'num', text: r.p.group === 'C' ? r.s.tt : '—' }),
          el('td', { class: 'num', text: r.s.fest }),
          el('td', { class: 'num', text: isLv ? '—' : r.s.t4 }),
          el('td', { class: 'num ' + (off ? 'off' : ''), text: isLv ? '—' : `${r.pct.toFixed(0)} %` }),
          el('td', null, isLv ? '' : bar)));
      });
    }
    const n = (v) => el('td', { class: 'num', text: v });
    const foot = el('tfoot', null, el('tr', null, el('th', { text: `Total (${rows.length} personas)` }),
      n(totals.work), n(totals.horasTrab), n(totals.horas), n(totals.v), el('td'), el('td'), n(totals.va), n(totals.b), n(totals.p), n(totals.fi), n(totals.tt), n(totals.fest), n(totals.t4), el('td'), el('td')));
    $('#yearSummary').replaceChildren(head, body, foot);
  }
  $('#sumExcel').addEventListener('click', () => {
    const { y } = currentView();
    doExport([], `Resumen ${y}.xlsx`, [y]);
  });
  $('#vacQuota').addEventListener('change', () => {
    const v = parseInt($('#vacQuota').value, 10);
    if (Number.isFinite(v) && v >= 0) { state.settings.vacQuota = v; save(); render(); }
  });

  // ---------- Selector de casilla (uno o varios días) ----------
  // Se puede elegir un día (clic), varios arrastrando con el ratón, o con Mayús+clic desde el último día pulsado.
  // En el selector, «hasta el» permite alargar el cambio a más días (útil en el móvil).
  let pickTarget = null;
  let drag = null, anchor = null, suppressClick = false;
  const cellsOf = (pid) => [...document.querySelectorAll(`#grid td.cell[data-pid="${CSS.escape(pid)}"]`)];
  function markRange(pid, a, b) {
    document.querySelectorAll('#grid td.cell.sel').forEach((td) => td.classList.remove('sel'));
    if (pid == null) return;
    const lo = Math.min(a, b), hi = Math.max(a, b);
    cellsOf(pid).forEach((td) => { const n = Number(td.dataset.n); if (n >= lo && n <= hi) td.classList.add('sel'); });
  }
  // ¿Es un día en que esta persona trabajaría según su patrón?
  function isWorkday(p, n) {
    const iso = E.isoOf(n);
    if (!E.inStaff(p, iso, iso)) return false;
    if (p.type === 'lv' || p.group === 'C') return E.weekday(n) < 5 && !(state.holidays || []).includes(iso);
    return !E.isOffCycle(p.phase, n);
  }
  function rangeDays(p, a, b, code, skipFree) {
    const out = [];
    for (let n = a; n <= b; n++) {
      const iso = E.isoOf(n);
      if (!E.inStaff(p, iso, iso) && code !== '__auto') continue;
      // Las bajas cuentan todos los días; vacaciones, permisos y turnos solo sus días de trabajo
      if (skipFree && code !== 'B' && code !== '' && code !== '__auto' && !isWorkday(p, n)) continue;
      out.push(iso);
    }
    return out;
  }
  // Mensaje de aviso si con estas vacaciones se pasa del máximo a la vez del turno ('' si no)
  function vacClash(p, isos) {
    const max = state.settings.maxVac[p.group];
    if (max == null || !isos.length) return '';
    const ns = isos.map(E.dnOfIso);
    const after = schedule(Math.max(...ns));
    const members = state.people.filter((x) => x.active !== false && x.group === p.group);
    const clash = [];
    ns.forEach((n) => {
      const who = members.filter((x) => E.isVac(after.code(x.id, n)));
      if (who.length > max) clash.push(`${fmt(n)}: ${who.map((x) => x.name).join(', ')}`);
    });
    if (!clash.length) return '';
    const list = clash.slice(0, 12).join('\n') + (clash.length > 12 ? `\n… y ${clash.length - 12} días más` : '');
    return `Con estas vacaciones habría más de ${max} persona(s) de ${E.GROUP_NAMES[p.group].toLowerCase()} de vacaciones a la vez:\n\n${list}\n\n¿Guardarlas igualmente?`;
  }
  function openPicker(td, endN) {
    const pid = td.dataset.pid, n = Number(td.dataset.n);
    const p = state.people.find((x) => x.id === pid);
    const lo = endN != null ? Math.min(n, endN) : n, hi = endN != null ? Math.max(n, endN) : n;
    pickTarget = { pid, a: lo, b: hi };
    anchor = { pid, n: lo };
    markRange(pid, lo, hi);
    const g = p.group;
    const shiftOpts = g === 'M' || g === 'C' ? ['M2', 'M4', 'MT4'] : g === 'T' ? ['T2', 'T4', 'MT4'] : ['N2', 'N4'];
    const others = E.SHIFT_CODES.filter((c) => !shiftOpts.includes(c) && c !== 'MT2');
    const pk = $('#picker');
    const btn = (code, label, cls) => el('button', { class: 'pk ' + (cls || cellClass(code)), 'data-code': code, text: label || code });
    const dlabel = (x) => { const f = E.fromDn(x); return `${WD[E.weekday(x)]} ${f.d}/${f.m + 1}/${f.y}`; };
    const until = el('input', { type: 'date', id: 'pkUntil', value: E.isoOf(hi), min: E.isoOf(lo), 'aria-label': 'Hasta el día' });
    const skip = el('input', { type: 'checkbox', id: 'pkSkip', checked: true });
    const count = el('span', { class: 'muted', id: 'pkCount' });
    const skipRow = el('label', { class: 'pk-skip', title: 'Las bajas (B) se ponen en todos los días' }, skip, ' Saltar sus días libres (salvo bajas)');
    const refresh = () => {
      const b = until.value ? Math.max(lo, E.dnOfIso(until.value)) : lo;
      pickTarget.b = b;
      markRange(pid, lo, b);
      const total = b - lo + 1;
      const work = rangeDays(p, lo, b, 'V', true).length;
      count.textContent = total > 1 ? `${total} días · ${work} de trabajo` : '';
      skipRow.classList.toggle('hidden', total <= 1);
    };
    until.addEventListener('change', refresh);
    pk.replaceChildren(
      el('div', { class: 'pk-title' }, el('strong', { text: p.name }), ` · ${dlabel(lo)}`),
      el('div', { class: 'pk-range' }, el('span', { text: 'Hasta el' }), until, count),
      skipRow,
      el('div', { class: 'pk-row' }, shiftOpts.map((c) => btn(c))),
      el('div', { class: 'pk-row' }, ['V', 'VA', 'B', 'P', 'FI'].map((c) => btn(c)), btn('', 'Libre', 'c-free')),
      el('div', { class: 'pk-note muted' }, `V = vacaciones de ${E.fromDn(lo).y} · VA = del año anterior (${E.fromDn(lo).y - 1})`),
      g === 'C' ? el('div', { class: 'pk-row' }, el('button', { class: 'pk c-tt', 'data-code': 'TT', text: 'TT · Teletrabajo' })) : null,
      el('details', null, el('summary', { text: 'Otros turnos' }), el('div', { class: 'pk-row' }, others.map((c) => btn(c)))),
      el('div', { class: 'pk-row' }, btn('__auto', 'Automático', 'c-auto'), el('button', { class: 'pk c-free', 'data-close': '1', text: 'Cerrar' })),
    );
    refresh();
    pk.classList.remove('hidden');
    const r = td.getBoundingClientRect();
    const w = pk.offsetWidth, h = pk.offsetHeight;
    let left = Math.min(window.innerWidth - w - 8, Math.max(8, r.left + r.width / 2 - w / 2));
    let top = r.bottom + 6; if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 6);
    pk.style.left = left + 'px'; pk.style.top = top + 'px';
    const first = pk.querySelector('.pk-row button'); if (first) first.focus();
  }
  function closePicker() { $('#picker').classList.add('hidden'); pickTarget = null; markRange(null); }
  $('#picker').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || !pickTarget) return;
    if (b.dataset.close) return closePicker();
    const code = b.dataset.code;
    const { pid, a, b: end } = pickTarget;
    const p = state.people.find((x) => x.id === pid);
    if (code === 'TT' && p.group !== 'C') return;
    const skip = end > a && $('#pkSkip').checked;
    const isos = rangeDays(p, a, end, code, skip);
    const before = { ...(state.overrides[pid] || {}) };
    state.overrides[pid] = state.overrides[pid] || {};
    isos.forEach((iso) => { if (code === '__auto') delete state.overrides[pid][iso]; else state.overrides[pid][iso] = code; });
    if (E.isVac(code)) {
      // Aviso si coincide con demasiadas vacaciones del mismo turno
      const clash = vacClash(p, isos);
      if (clash && !confirm(clash)) { state.overrides[pid] = before; closePicker(); toast('No se han guardado las vacaciones'); return; }
    }
    save(); closePicker(); render();
    if (isos.length > 1) toast(`${p.name}: ${code === '__auto' ? 'automático' : code || 'libre'} en ${isos.length} días`);
  });
  // Arrastrar con el ratón para elegir varios días seguidos de la misma persona
  $('#grid').addEventListener('mousedown', (e) => {
    const td = e.target.closest('td.cell'); if (!td || e.button !== 0) return;
    e.preventDefault();
    const n = Number(td.dataset.n);
    const start = e.shiftKey && anchor && anchor.pid === td.dataset.pid ? anchor.n : n;
    drag = { td: e.shiftKey && anchor && anchor.pid === td.dataset.pid ? cellsOf(td.dataset.pid).find((c) => Number(c.dataset.n) === start) || td : td, pid: td.dataset.pid, a: start, b: n };
    markRange(drag.pid, drag.a, drag.b);
  });
  $('#grid').addEventListener('mouseover', (e) => {
    if (!drag) return;
    const td = e.target.closest('td.cell'); if (!td || td.dataset.pid !== drag.pid) return;
    drag.b = Number(td.dataset.n);
    markRange(drag.pid, drag.a, drag.b);
  });
  document.addEventListener('mouseup', () => {
    if (!drag) return;
    const d = drag; drag = null; suppressClick = true;
    setTimeout(() => { suppressClick = false; }, 0);
    openPicker(d.td, d.b);
  });
  $('#grid').addEventListener('click', (e) => {
    if (suppressClick) return;
    const td = e.target.closest('td.cell'); if (td) openPicker(td);
  });
  $('#grid').addEventListener('keydown', (e) => { const td = e.target.closest('td.cell'); if (td && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openPicker(td); } });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePicker(); });
  document.addEventListener('mousedown', (e) => { if (!e.target.closest('#picker') && !e.target.closest('td.cell')) closePicker(); });

  // ---------- Personal ----------
  function nextOffStart(p, fromDn) {
    for (let n = fromDn; n < fromDn + 9; n++) if (E.mod(n - E.REF - p.phase, 9) === 0) return n;
    return fromDn;
  }
  // Fecha de alta: antes de ella no se le ponen turnos y el cupo de vacaciones es proporcional
  function altaInput(p) {
    const inp = el('input', { type: 'date', value: p.startDate || '', 'aria-label': `Alta de ${p.name}`, title: 'Primer día en plantilla (vacío = desde siempre)' });
    inp.addEventListener('change', () => { if (inp.value) p.startDate = inp.value; else delete p.startDate; save(); toast(`Alta de ${p.name} actualizada`); });
    return inp;
  }
  // Fecha de fin: último día en plantilla; a partir del mes siguiente ya no aparece
  function finInput(p) {
    const inp = el('input', { type: 'date', value: p.endDate || '', class: p.endDate ? 'ended' : '', 'aria-label': `Último día de ${p.name}`, title: 'Último día en plantilla (vacío = sigue)' });
    inp.addEventListener('change', () => {
      if (inp.value) p.endDate = inp.value; else delete p.endDate;
      inp.className = p.endDate ? 'ended' : '';
      save(); toast(p.endDate ? `${p.name} trabaja hasta el ${fmt(E.dnOfIso(p.endDate))}` : `${p.name} sigue en plantilla`);
    });
    return inp;
  }
  function renderStaff(y, m) {
    const from = E.dn(y, m, 1);
    const head = el('thead', null, el('tr', null, ['Nombre', 'Turno', 'Tipo', 'Primer día libre / turno fijo', 'Terminal', 'Alta', 'Fin (último día)', 'Activo', 'Orden / eliminar'].map((h) => el('th', { text: h }))));
    const body = el('tbody');
    for (const g of E.SECTIONS) {
      body.append(el('tr', { class: 'section s-' + g }, el('th', { colspan: 9, text: E.GROUP_NAMES[g] })));
      state.people.filter((p) => p.group === g).forEach((p) => {
        const upd = (fn) => () => { fn(); save(); renderStaff(y, m); };
        const name = el('input', { type: 'text', value: p.name, 'aria-label': 'Nombre' });
        name.addEventListener('change', () => { p.name = name.value.trim() || p.name; save(); });
        const grp = el('select', { 'aria-label': 'Turno' }, E.SECTIONS.map((x) => el('option', { value: x, text: E.GROUP_NAMES[x], selected: x === p.group })));
        grp.addEventListener('change', upd(() => {
          p.group = grp.value;
          if (p.group === 'C') { p.type = 'lv'; p.fixedCode = 'M2'; p.guardLetter = p.guardLetter || state.settings.guardLetters[0]; }
          else if (p.type === 'lv') p.fixedCode = grp.value === 'T' && p.fixedCode === 'MT4' ? 'MT4' : grp.value + '2';
        }));
        const typ = el('select', { 'aria-label': 'Tipo' }, el('option', { value: 'rot', text: '6-3', selected: p.type === 'rot' }), el('option', { value: 'lv', text: 'L-V', selected: p.type === 'lv' }));
        typ.addEventListener('change', upd(() => { p.type = typ.value; if (p.type === 'lv' && !p.fixedCode) p.fixedCode = p.group + '2'; }));
        let detail;
        if (p.type === 'rot') {
          detail = el('input', { type: 'date', value: E.isoOf(nextOffStart(p, from)), 'aria-label': 'Primer día libre' });
          detail.addEventListener('change', () => { if (!detail.value) return; p.phase = E.mod(E.dnOfIso(detail.value) - E.REF, 9); save(); toast(`Ciclo de ${p.name} actualizado`); });
        } else {
          const opts = p.group === 'M' ? ['M2', 'M4', 'MT4', 'MT2'] : p.group === 'T' ? ['T2', 'T4', 'MT4', 'MT2'] : p.group === 'C' ? ['M2', 'M4', 'GUARD'] : ['N2', 'N4'];
          const label = (c) => (c === 'GUARD' ? 'M4 su semana de guardia, M2 la otra' : c);
          detail = el('select', { 'aria-label': 'Turno fijo' }, opts.map((c) => el('option', { value: c, text: label(c), selected: c === p.fixedCode })));
          detail.addEventListener('change', () => { p.fixedCode = detail.value; save(); renderStaff(y, m); });
          if (p.fixedCode === 'GUARD') {
            const gl = el('select', { 'aria-label': 'Su guardia', title: 'Letra de su guardia' }, state.settings.guardLetters.map((l) => el('option', { value: l, text: `guardia ${l}`, selected: l === p.guardLetter })));
            gl.addEventListener('change', () => { p.guardLetter = gl.value; save(); });
            detail = el('span', { class: 'nowrap' }, detail, ' ', gl);
          }
        }
        let term;
        if (p.type === 'rot') {
          term = el('select', { 'aria-label': 'Terminal' }, [['', 'Automática'], ['2', 'Siempre T2'], ['4', 'Siempre T4']].map(([v, t]) => el('option', { value: v, text: t, selected: (p.fixedTerminal || '') === v })));
          term.addEventListener('change', () => { p.fixedTerminal = term.value; save(); });
        } else term = el('span', { class: 'muted', text: '—' });
        const act = el('input', { type: 'checkbox', checked: p.active !== false, 'aria-label': 'Activo' });
        act.addEventListener('change', () => { p.active = act.checked; save(); });
        const idx = state.people.indexOf(p);
        const move = (d) => upd(() => {
          const same = state.people.filter((x) => x.group === p.group);
          const j = same.indexOf(p) + d; if (j < 0 || j >= same.length) return;
          const other = same[j]; const oi = state.people.indexOf(other);
          state.people[idx] = other; state.people[oi] = p;
        });
        const del = el('button', { class: 'icon danger-text del-person', title: `Eliminar a ${p.name}`, 'aria-label': `Eliminar a ${p.name}`, text: '✕ Eliminar' });
        del.addEventListener('click', () => { if (confirm(`¿Eliminar a ${p.name}? Se borran también sus cambios manuales.`)) { state.people = state.people.filter((x) => x !== p); delete state.overrides[p.id]; if (state.history) delete state.history[p.id]; save(); renderStaff(y, m); toast(`${p.name} eliminado`); } });
        body.append(el('tr', null, el('td', null, name), el('td', null, grp), el('td', null, typ), el('td', null, detail), el('td', null, term), el('td', null, altaInput(p)), el('td', null, finInput(p)), el('td', { class: 'center' }, act),
          el('td', { class: 'nowrap' }, el('button', { class: 'icon', title: 'Subir', 'aria-label': 'Subir', text: '↑', onclick: move(-1) }), el('button', { class: 'icon', title: 'Bajar', 'aria-label': 'Bajar', text: '↓', onclick: move(1) }), del)));
      });
    }
    $('#staff').replaceChildren(head, body);
  }
  $('#addPerson').addEventListener('click', () => {
    const name = prompt('Nombre de la persona'); if (!name) return;
    let id = window.Importer.slug(name) || 'p'; while (state.people.some((p) => p.id === id)) id += '-1';
    // Fase libre: la menos usada en mañana para equilibrar
    const used = state.people.filter((p) => p.group === 'M' && p.type === 'rot').map((p) => p.phase);
    let phase = 0, min = 1e9; for (let ph = 0; ph < 9; ph++) { const c = used.filter((x) => x === ph).length; if (c < min) { min = c; phase = ph; } }
    const { y, m } = currentView();
    state.people.push({ id, name: name.trim(), group: 'M', type: 'rot', phase, fixedCode: '', fixedTerminal: '', active: true, startDate: E.isoOf(E.dn(y, m, 1)) });
    save(); render(); toast('Añadida. Ajusta su turno y su primer día libre.');
  });

  // ---------- Ausencias ----------
  function absenceRuns() {
    const runs = [];
    for (const p of state.people) {
      const ov = state.overrides[p.id]; if (!ov) continue;
      const items = Object.keys(ov).filter((k) => E.ABSENCE_CODES.includes(ov[k])).sort();
      let cur = null;
      for (const iso of items) {
        const n = E.dnOfIso(iso), c = ov[iso];
        // Un bloque sigue aunque haya días libres en medio (máx. 3)
        if (cur && cur.code === c && n - cur.to <= 4) { cur.to = n; cur.days.push(iso); }
        else { cur = { p, code: c, from: n, to: n, days: [iso] }; runs.push(cur); }
      }
    }
    return runs.sort((a, b) => a.from - b.from);
  }
  const fmt = (n) => { const f = E.fromDn(n); return `${String(f.d).padStart(2, '0')}/${String(f.m + 1).padStart(2, '0')}/${f.y}`; };
  function renderAbsences(y, m) {
    const sel = $('#absPerson');
    const prev = sel.value;
    sel.replaceChildren(...E.SECTIONS.map((g) => el('optgroup', { label: E.GROUP_NAMES[g] }, state.people.filter((p) => p.group === g && p.active !== false && !(p.endDate && p.endDate < E.isoOf(E.dn(+$('#yearSel').value, +$('#monthSel').value, 1)))).map((p) => el('option', { value: p.id, text: p.name })))));
    if (prev) sel.value = prev;
    if (!$('#absFrom').value) { $('#absFrom').value = E.isoOf(E.dn(y, m, 1)); $('#absTo').value = E.isoOf(E.dn(y, m, 1)); }
    const runs = absenceRuns();
    const names = { V: 'Vacaciones', B: 'Baja', P: 'Permiso', FI: 'Falta injustificada' };
    if (!runs.length) { $('#absList').replaceChildren(el('p', { class: 'muted', text: 'No hay ausencias marcadas a mano.' })); return; }
    const tbl = el('table', { class: 'staff' }, el('thead', null, el('tr', null, ['Persona', 'Tipo', 'Desde', 'Hasta', 'Días', ''].map((h) => el('th', { text: h })))),
      el('tbody', null, runs.map((r) => el('tr', null, el('td', { text: r.p.name }), el('td', null, el('i', { class: 'sw ' + cellClass(r.code), text: r.code }), ' ', names[r.code]),
        el('td', { text: fmt(r.from) }), el('td', { text: fmt(r.to) }), el('td', { text: r.days.length }),
        el('td', null, el('button', { class: 'ghost small', text: 'Quitar', onclick: () => { r.days.forEach((iso) => delete state.overrides[r.p.id][iso]); save(); render(); } }))))));
    $('#absList').replaceChildren(tbl);
  }
  $('#absForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const pid = $('#absPerson').value, code = $('#absType').value;
    let a = E.dnOfIso($('#absFrom').value), b = E.dnOfIso($('#absTo').value);
    if (b < a) [a, b] = [b, a];
    const p = state.people.find((x) => x.id === pid);
    const onlyWork = $('#absOnlyWork').checked;
    // Para saber qué días le tocaba trabajar, calculamos sin sus ausencias en ese tramo
    const saved = { ...(state.overrides[pid] || {}) };
    for (let n = a; n <= b; n++) if (state.overrides[pid]) delete state.overrides[pid][E.isoOf(n)];
    const sched = onlyWork ? schedule(b) : null;
    state.overrides[pid] = state.overrides[pid] || {};
    let count = 0;
    for (let n = a; n <= b; n++) {
      const iso = E.isoOf(n);
      if (!onlyWork || E.isShift(sched.code(pid, n))) { state.overrides[pid][iso] = code; count++; }
      else if (saved[iso] != null && !E.ABSENCE_CODES.includes(saved[iso])) state.overrides[pid][iso] = saved[iso];
    }
    if (E.isVac(code) && count) {
      const after = schedule(b);
      const members = state.people.filter((x) => x.active !== false && x.group === p.group);
      const max = state.settings.maxVac[p.group];
      const clash = [];
      for (let n = a; n <= b; n++) {
        if (after.code(pid, n) !== code) continue;
        const who = members.filter((x) => E.isVac(after.code(x.id, n)));
        if (who.length > max) clash.push(`${fmt(n)}: ${who.map((x) => x.name).join(', ')}`);
      }
      if (clash.length) {
        const list = clash.slice(0, 12).join('\n') + (clash.length > 12 ? `\n… y ${clash.length - 12} días más` : '');
        if (!confirm(`Con estas vacaciones habría más de ${max} persona(s) de ${E.GROUP_NAMES[p.group].toLowerCase()} de vacaciones a la vez:\n\n${list}\n\n¿Guardarlas igualmente?`)) {
          state.overrides[pid] = saved; save(); render(); toast('No se han guardado las vacaciones'); return;
        }
      }
    }
    save(); render(); toast(`${count} día(s) marcados como ${code} para ${p.name}`);
  });

  // ---------- Ajustes ----------
  function renderSettings() {
    const s = state.settings;
    $('#t4M').value = s.t4Target.M; $('#t4T').value = s.t4Target.T; $('#t4N').value = s.t4Target.N; $('#hours').value = s.hoursPerShift;
    $('#guardA').value = s.guardLetters[0]; $('#guardB').value = s.guardLetters[1];
    $('#maxVM').value = s.maxVac.M; $('#maxVT').value = s.maxVac.T; $('#maxVN').value = s.maxVac.N;
    const t = new Date(); const today = E.dn(t.getFullYear(), t.getMonth(), t.getDate());
    $('#guardNow').textContent = `Esta semana: ${E.guardLetter(s, today)}`;
    $('#holidays').value = state.holidays.slice().sort().map((iso) => fmt(E.dnOfIso(iso))).join('\n');
    $('#dataInfo').textContent = `${state.people.length} personas. ` + (state.sourceMonths && state.sourceMonths.length ? `Importado: ${state.sourceMonths[0]} – ${state.sourceMonths[state.sourceMonths.length - 1]} (${state.sourceMonths.length} meses). ` : '') +
      (state.genStart != null ? `Generación automática desde el ${fmt(state.genStart)}.` : '');
  }
  const num = (id, def) => { const v = parseInt($(id).value, 10); return Number.isFinite(v) && v >= 0 ? v : def; };
  ['#t4M', '#t4T', '#t4N', '#hours'].forEach((id) => $(id).addEventListener('change', () => {
    const s = state.settings;
    s.t4Target = { M: num('#t4M', 3), T: num('#t4T', 2), N: num('#t4N', 2) };
    s.hoursPerShift = num('#hours', 8) || 8; save(); toast('Guardado');
  }));
  ['#maxVM', '#maxVT', '#maxVN'].forEach((id) => $(id).addEventListener('change', () => {
    state.settings.maxVac = { M: num('#maxVM', 3), T: num('#maxVT', 2), N: num('#maxVN', 2) }; save(); toast('Guardado');
  }));
  ['#guardA', '#guardB'].forEach((id) => $(id).addEventListener('change', () => {
    state.settings.guardLetters = [$('#guardA').value.trim().toUpperCase() || 'M', $('#guardB').value.trim().toUpperCase() || 'C']; save(); renderSettings();
  }));
  $('#swapGuard').addEventListener('click', () => { state.settings.guardLetters.reverse(); save(); renderSettings(); toast('Guardias intercambiadas'); });
  $('#saveHolidays').addEventListener('click', () => {
    const bad = []; const out = new Set();
    $('#holidays').value.split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean).forEach((line) => {
      const mm = line.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/) || null;
      const iso = line.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (mm) { let yy = +mm[3]; if (yy < 100) yy += 2000; out.add(E.isoOf(E.dn(yy, +mm[2] - 1, +mm[1]))); }
      else if (iso) out.add(line); else bad.push(line);
    });
    state.holidays = [...out].sort(); save(); renderSettings();
    $('#holMsg').textContent = bad.length ? `No entiendo: ${bad.join(', ')}` : `${out.size} festivos guardados`;
  });

  // ---------- Importar / exportar ----------
  async function importExcel(file) {
    try {
      const wb = new window.ExcelJS.Workbook();
      await wb.xlsx.load(await file.arrayBuffer());
      const r = window.Importer.buildState(wb);
      if (state.people.length && !confirm('Esto sustituye la plantilla y el historial por lo que hay en el Excel. Las vacaciones y cambios que hayas marcado en la web a partir del mes siguiente al último del Excel se conservan. ¿Continuar?')) return;
      const s = defaults();
      s.settings = { ...state.settings, guardLetters: r.guardLetters };
      s.people = r.people; s.history = r.history; s.genStart = r.genStart; s.sourceMonths = r.sourceMonths;
      // Conservar lo marcado a mano en fechas posteriores al Excel
      r.people.forEach((p) => {
        const old = state.overrides[p.id]; if (!old) return;
        const keep = {};
        for (const iso in old) if (E.dnOfIso(iso) >= r.genStart) keep[iso] = old[iso];
        if (Object.keys(keep).length) s.overrides[p.id] = keep;
      });
      // Conservar cupos de vacaciones personalizados
      r.people.forEach((p) => {
        const o = state.people.find((x) => x.id === p.id); if (!o) return;
        if (o.vacQuota != null) p.vacQuota = o.vacQuota;
        if (!p.startDate && o.startDate) p.startDate = o.startDate;
      });
      s.holidays = [...new Set([...(state.holidays || []), ...r.holidays, ...defaultHolidays()])].sort();
      s.holidaysVersion = HOLIDAYS_VERSION;
      // En una reimportación se queda en el mes y la pestaña que se estaban viendo
      const first = !state.people.length;
      const f = E.fromDn(r.genStart); s.view = first || !state.view ? { y: f.y, m: f.m } : state.view;
      state = s; save(); if (first) tab = 'cuadrante'; render();
      const lv = r.people.filter((p) => p.type === 'lv').length;
      toast(`Importadas ${r.people.length} personas (${lv} L-V) (${r.sourceMonths.length} meses: ${r.sourceMonths[0]} – ${r.sourceMonths[r.sourceMonths.length - 1]}). Revisa la pestaña Personal.`);
    } catch (err) {
      console.error(err); alert('No he podido leer el Excel: ' + err.message);
    }
  }
  // Calendario oficial de Madrid donde lo hay; para otros años, los nacionales de fecha fija
  function defaultHolidays() {
    const y0 = new Date().getFullYear(); const out = madridList();
    for (let y = y0; y <= y0 + 2; y++) if (!MADRID_HOLIDAYS[y]) ['01-01', '01-06', '05-01', '08-15', '10-12', '11-01', '12-06', '12-08', '12-25'].forEach((d) => out.push(`${y}-${d}`));
    return [...new Set(out)].sort();
  }
  $$('.importFile').forEach((inp) => inp.addEventListener('change', () => { if (inp.files[0]) importExcel(inp.files[0]); inp.value = ''; }));
  $('#startEmpty').addEventListener('click', () => {
    const name = prompt('Nombre de la primera persona'); if (!name) return;
    state.people.push({ id: window.Importer.slug(name) || 'p1', name: name.trim(), group: 'M', type: 'rot', phase: 0, fixedCode: '', fixedTerminal: '', active: true });
    state.holidays = defaultHolidays(); save(); tab = 'personal'; render();
  });
  $('#exportJson').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 1)], { type: 'application/json' });
    const a = el('a', { href: URL.createObjectURL(blob), download: `planillas-copia-${new Date().toISOString().slice(0, 10)}.json` });
    document.body.append(a); a.click(); a.remove();
  });
  $('#importJson').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try { const s = JSON.parse(await f.text()); if (!Array.isArray(s.people)) throw new Error('formato'); state = migrate({ ...defaults(), holidaysVersion: 1, quotaVersion: 1, startVersion: 1, coordVersion: 1, ...s, settings: { ...defaults().settings, ...s.settings } }); save(); render(); toast('Copia restaurada'); }
    catch (err) { alert('Ese archivo no es una copia válida.'); }
  });
  $('#resetAll').addEventListener('click', () => { if (confirm('¿Borrar toda la plantilla, ausencias y ajustes de este navegador?')) { state = defaults(); save(); tab = 'cuadrante'; render(); } });

  async function doExport(months, filename, summaryYears) {
    const lastY = Math.max(...months.map((x) => x.y), ...(summaryYears || []));
    const last = summaryYears && summaryYears.length ? { y: lastY, m: 11 } : months[months.length - 1];
    if (months.length) ensureGenStart(months[0].y, months[0].m); else ensureGenStart(lastY, 0);
    const sched = schedule(summaryYears && summaryYears.length ? E.dn(lastY + 1, 11, 31) : E.dn(last.y, last.m, E.daysInMonth(last.y, last.m)));
    try { await window.Exporter.exportMonths(state, sched, months, MONTHS, filename, summaryYears || []); }
    catch (err) { console.error(err); alert('No se pudo generar el Excel: ' + err.message); }
  }
  $('#exportMonth').addEventListener('click', () => { const { y, m } = currentView(); doExport([{ y, m }], `Cuadrante ${MONTHS[m]} ${y}.xlsx`); });
  // Descarga por años: una pestaña por mes
  const closeYears = () => $('#yearsDlg').classList.add('hidden');
  $('#exportYear').addEventListener('click', () => {
    const { y } = currentView();
    $('#yearFrom').value = y; $('#yearTo').value = y;
    $('#yearsDlg').classList.remove('hidden'); $('#yearFrom').focus();
  });
  $('#yearsCancel').addEventListener('click', closeYears);
  $('#yearsDlg').addEventListener('click', (e) => { if (e.target.id === 'yearsDlg') closeYears(); });
  $$('#yearsDlg [data-years]').forEach((b) => b.addEventListener('click', () => {
    const [a, z] = b.dataset.years.split(',').map(Number); const y = currentView().y;
    $('#yearFrom').value = y + a; $('#yearTo').value = y + z;
  }));
  $('#yearsForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    let a = parseInt($('#yearFrom').value, 10), b = parseInt($('#yearTo').value, 10);
    if (!(a > 1999 && b > 1999)) return;
    if (b < a) [a, b] = [b, a];
    if (b - a > 4) { alert('Como máximo 5 años de una vez.'); return; }
    const months = [];
    for (let y = a; y <= b; y++) for (let m = 0; m < 12; m++) months.push({ y, m });
    closeYears();
    toast('Preparando el Excel…');
    const years = []; for (let y = a; y <= b; y++) years.push(y);
    await doExport(months, a === b ? `Cuadrante ${a}.xlsx` : `Cuadrante ${a}-${b}.xlsx`, years);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeYears(); });
  $('#printBtn').addEventListener('click', () => { tab = 'cuadrante'; render(); setTimeout(() => window.print(), 50); });

  // ---------- Navegación ----------
  $('#prevMonth').addEventListener('click', () => { const { y, m } = currentView(); setView(y, m - 1); });
  $('#nextMonth').addEventListener('click', () => { const { y, m } = currentView(); setView(y, m + 1); });
  $('#monthSel').addEventListener('change', () => setView(currentView().y, Number($('#monthSel').value)));
  $('#yearSel').addEventListener('change', () => { const y = parseInt($('#yearSel').value, 10); if (y >= 2000 && y <= 2100) setView(y, currentView().m); });
  $('#tabs').addEventListener('click', (e) => { const b = e.target.closest('button[data-tab]'); if (b) { tab = b.dataset.tab; render(); } });

  // ---------- Uso sin internet ----------
  // ---------- Descargar la aplicación en un solo archivo, con los datos de ahora ----------
  const APP_FILES = ['lib/exceljs.min.js', 'js/engine.js', 'js/importer.js', 'js/exporter.js', 'js/app.js'];
  async function sourceOf(path, tag) {
    // En la versión de un solo archivo el código ya está dentro; en la web se pide al servidor
    const inline = document.querySelector(`${tag}[data-src="${path}"]`);
    if (inline && inline.textContent.trim()) return inline.textContent;
    const res = await fetch(path, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`No se pudo leer ${path}`);
    return res.text();
  }
  async function downloadStandalone() {
    if (!window.__SHELL) throw new Error('falta el esqueleto de la página');
    const esc = (t) => t.replace(/<\/script/gi, '<\\/script');
    let html = window.__SHELL
      .replace(/\s*<!-- web-only -->[\s\S]*?<!-- \/web-only -->/, '')
      .replace(/<script id="preloaded">[\s\S]*?<\/script>\s*/g, '')
      .replace(/<script data-src="[^"]*">[\s\S]*?<\/script>\s*/g, '');
    // Estilos dentro del archivo
    const css = await sourceOf('css/styles.css', 'style');
    html = html.replace(/<link rel="stylesheet" href="[^"]*">|<style data-src="css\/styles.css">[\s\S]*?<\/style>/, () => `<style data-src="css/styles.css">\n${css}\n</style>`);
    // Datos de ahora + código
    const now = Date.now();
    const data = JSON.stringify({ ...state, exportedAt: now, exportId: `${now}-${Math.random().toString(36).slice(2, 8)}` }).replace(/<\//g, '<\\/');
    let tail = `<script id="preloaded">\nwindow.PRELOADED_STATE = ${data};\n</script>\n`;
    for (const f of APP_FILES) tail += `<script data-src="${f}">\n${esc(await sourceOf(f, 'script'))}\n</script>\n`;
    const k = html.lastIndexOf('</body>');
    html = '<!doctype html>\n' + html.slice(0, k) + tail + html.slice(k);
    const d = new Date();
    const name = `planillas-turnos-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.html`;
    const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
    const a = el('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    return name;
  }
  const onHtml = async () => {
    try { const name = await downloadStandalone(); toast(`Descargado ${name}: ábrelo con doble clic (ya lleva tus datos)`); }
    catch (err) { console.error(err); alert('No se pudo preparar el archivo HTML: ' + err.message); }
  };
  $('#htmlBtn').addEventListener('click', onHtml);
  $('#singleBtn').addEventListener('click', onHtml);

  const isFile = location.protocol === 'file:';
  if (isFile) {
    // Ya es la versión local: no tiene sentido instalarla, pero sí descargar otra copia con los datos de ahora
    $('#optInstall').classList.add('hidden');
  } else {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
    let deferred = null;
    const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    if (standalone) $('#installHelp').textContent = 'Ya la estás usando como aplicación instalada.';
    else if (ios) $('#installHelp').textContent = 'En iPhone o iPad: abre esta página en Safari, pulsa el botón Compartir y elige «Añadir a pantalla de inicio».';
    else $('#installHelp').textContent += ' Si no ves el botón, usa el menú del navegador: «Instalar aplicación» (Chrome / Edge) o «Añadir a pantalla de inicio» (Android).';
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; $('#installBtn').classList.remove('hidden'); });
    $('#installBtn').addEventListener('click', async () => {
      if (!deferred) return;
      deferred.prompt();
      const { outcome } = await deferred.userChoice;
      deferred = null; $('#installBtn').classList.add('hidden');
      if (outcome === 'accepted') toast('Aplicación instalada');
    });
    window.addEventListener('appinstalled', () => { $('#installHelp').textContent = 'Instalada. Ya la puedes abrir desde su icono.'; });
  }

  $('#undoBtn').addEventListener('click', undo);
  $('#redoBtn').addEventListener('click', redo);
  document.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    if (e.target.closest('input, textarea, select, [contenteditable]')) return; // deshacer del propio campo
    const k = e.key.toLowerCase();
    if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
    else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); redo(); }
  });
  updateUndo();
  render();
})();
