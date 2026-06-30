(() => {
  'use strict';

  const APP_VERSION = '3.1.1-ajustes-estaveis';
  const STORAGE_DB = 'glvma-db-v15';
  const STORAGE_AUTH = 'glvma-admin-auth-v15';
  const STORAGE_FAV = 'glvma-favoritos-v15';
  const STORAGE_NOTIF = 'glvma-notificacoes-ativadas-v15';
  const STORAGE_FONT = 'glvma-font-size-v15';
  // Controle temporário da rolagem automática na tela do louvor.
  const DEFAULT_ADMIN = { user: 'admin', pass: 'Salmos51' };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const main = $('#main');
  const modal = $('#modal');
  const toastBox = $('#toast');

  const state = {
    page: 'home',
    lastPage: 'home',
    adminPage: 'avisos',
    db: null,
    admin: false,
    searchScope: 'all',
    musicMenuType: 'all',
    song: null,
    songTab: 'letra',
    songMode: 'cantor',
    songNavContext: null,
    songControlsOpen: false,
    songEditingMusician: false,
    songDraft: '',
    transpose: 0,
    autoScrollPercent: 0,
    autoScrollFrame: null,
    fontSize: Number(localStorage.getItem(STORAGE_FONT) || 18),
    deferredPrompt: null,
    firebaseReady: false,
    isStandalone: window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true
  };

  const COLLECTION_LABELS = {
    harpa: 'Hinos da Harpa',
    congregacionais: 'Louvores Congregacionais',
    exercicios: 'Exercícios Vocais',
    comunicados: 'Comunicados',
    membros: 'Membros',
    notificacoes: 'Notificações',
    atalhos: 'Atalhos rápidos'
  };

  const SONG_COLLECTIONS = ['harpa', 'congregacionais'];

  const strip = (v) => String(v ?? '').trim();
  const uid = (prefix = 'id') => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const html = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const nl2br = (v) => html(v).replace(/\n/g, '<br>');
  const normalize = (v) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const URL_RE = /(https?:\/\/[^\s<>()"']+)/gi;

  function cleanUrl(url) {
    return String(url || '').trim().replace(/[.,;!?]+$/, '');
  }

  function extractUrls(text) {
    return Array.from(new Set(String(text || '').match(URL_RE) || [])).map(cleanUrl).filter(Boolean);
  }

  function shortUrl(url) {
    try {
      const u = new URL(url);
      return (u.hostname.replace(/^www\./, '') + u.pathname).slice(0, 58);
    } catch {
      return String(url || '').slice(0, 58);
    }
  }

  function richText(text) {
    return html(text || '').replace(URL_RE, (raw) => {
      const url = cleanUrl(raw);
      return `<button class="inline-link open-link" type="button" data-url="${html(url)}">${html(shortUrl(url))}</button>`;
    }).replace(/\n/g, '<br>');
  }

  function youtubeVideoId(url) {
    try {
      const u = new URL(url);
      let id = '';
      if (u.hostname.includes('youtu.be')) id = u.pathname.split('/').filter(Boolean)[0] || '';
      else if (u.hostname.includes('youtube.com') || u.hostname.includes('youtube-nocookie.com')) {
        if (u.pathname.startsWith('/watch')) id = u.searchParams.get('v') || '';
        else if (u.pathname.startsWith('/shorts/') || u.pathname.startsWith('/embed/')) id = u.pathname.split('/').filter(Boolean)[1] || '';
      }
      id = id.replace(/[^a-zA-Z0-9_-]/g, '');
      return id || '';
    } catch { return ''; }
  }

  function youtubeWatchUrl(url) {
    const id = youtubeVideoId(url);
    return id ? `https://www.youtube.com/watch?v=${id}` : cleanUrl(url);
  }

  function youtubeEmbedUrl(url) {
    const id = youtubeVideoId(url);
    if (!id) return '';
    const params = new URLSearchParams({
      rel: '0',
      modestbranding: '1',
      playsinline: '1',
      enablejsapi: '1',
      iv_load_policy: '3'
    });
    if (/^https?:\/\//i.test(location.origin || '')) {
      params.set('origin', location.origin);
      params.set('widget_referrer', location.href.split('#')[0]);
    }
    return `https://www.youtube.com/embed/${id}?${params.toString()}`;
  }

  function isDirectAudio(url) { return /\.(mp3|m4a|aac|ogg|opus|wav|webm)(\?|#|$)/i.test(url || ''); }
  function isDirectVideo(url) { return /\.(mp4|webm|mov)(\?|#|$)/i.test(url || ''); }
  function isDirectImage(url) { return /\.(png|jpe?g|gif|webp|svg)(\?|#|$)/i.test(url || ''); }

  function mediaPreview(url, title = 'Conteúdo') {
    const safe = html(url);
    const embed = youtubeEmbedUrl(url);
    if (embed) {
      const watch = html(youtubeWatchUrl(url));
      const localHint = location.protocol === 'file:' ? '<p class="install-hint">O YouTube pode bloquear vídeos quando o app é aberto pelo arquivo local. Publique em GitHub Pages/Netlify ou use o APK/WebView para testar com origem HTTPS.</p>' : '';
      return `<div class="media-frame youtube-frame"><iframe src="${html(embed)}" title="${html(title)}" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen" allowfullscreen webkitallowfullscreen mozallowfullscreen data-glvma-youtube-player="1"></iframe></div>${localHint}<p class="install-hint youtube-hint">Se aparecer erro 153 ou o vídeo bloquear incorporação, use o botão abaixo. Isso depende da configuração do próprio YouTube/vídeo.</p><div class="btn-row compact-media-actions"><a class="ghost" href="${watch}" target="_blank" rel="noopener">Assistir no YouTube</a></div>`;
    }
    if (isDirectAudio(url)) return `<audio controls src="${safe}" style="width:100%"></audio>`;
    if (isDirectVideo(url)) return `<video controls src="${safe}" style="width:100%;max-height:70vh;border-radius:18px"></video>`;
    if (isDirectImage(url)) return `<img src="${safe}" alt="${html(title)}" style="width:100%;border-radius:18px">`;
    return `<div class="media-frame generic"><iframe src="${safe}" title="${html(title)}" referrerpolicy="strict-origin-when-cross-origin" allow="fullscreen" allowfullscreen></iframe></div><p class="install-hint">Se o site bloquear a visualização interna, use o botão abaixo.</p>`;
  }

  function linkPreviews(text, title = 'Conteúdo') {
    const urls = extractUrls(text);
    if (!urls.length) return '';
    return `<div class="embedded-links">${urls.slice(0, 3).map(url => `<div class="embedded-link-card"><strong>Conteúdo vinculado</strong>${mediaPreview(url, title)}<div class="btn-row"><button class="secondary open-link" data-url="${html(url)}">Abrir dentro do app</button><a class="ghost" href="${html(url)}" target="_blank" rel="noopener">Abrir fora</a></div></div>`).join('')}</div>`;
  }

  function openLinkInApp(url) {
    url = cleanUrl(url);
    if (!/^https?:\/\//i.test(url)) return toast('Link inválido.');
    openModal(`<div class="modal-card modal-media"><div class="section-title"><div><h2>Conteúdo aberto no app</h2><p>${html(shortUrl(url))}</p></div><button class="icon-btn close-modal">×</button></div>${mediaPreview(url, 'Conteúdo aberto no app')}<div class="btn-row"><a class="ghost" href="${html(url)}" target="_blank" rel="noopener">Abrir fora do app</a></div></div>`);
  }
  const byDate = () => new Date().toISOString().slice(0, 10);

  function clone(obj) { return JSON.parse(JSON.stringify(obj || {})); }

  function readStored(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
  }

  function writeStored(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  function mergeDefaults(seed, stored) {
    if (!stored || typeof stored !== 'object') return seed;
    const output = Array.isArray(seed) ? (Array.isArray(stored) && stored.length ? stored : seed) : { ...seed };
    Object.keys(stored).forEach((key) => {
      const sv = seed ? seed[key] : undefined;
      const tv = stored[key];
      if (Array.isArray(tv)) output[key] = tv;
      else if (tv && typeof tv === 'object' && sv && typeof sv === 'object' && !Array.isArray(sv)) output[key] = mergeDefaults(sv, tv);
      else output[key] = tv;
    });
    output.versao = seed.versao || APP_VERSION;
    return output;
  }

  function loadDb() {
    const seed = clone(window.SEED_DB || {});
    const stored = readStored(STORAGE_DB, null);
    const merged = mergeDefaults(seed, stored);
    merged.__loadedAt = merged.__loadedAt || new Date().toISOString();
    localStorage.setItem(STORAGE_DB, JSON.stringify(merged));
    return merged;
  }

  function saveDb(options = {}) {
    state.db.versao = state.db.versao || APP_VERSION;
    state.db.atualizadoEm = new Date().toLocaleString('pt-BR');
    state.db.__editedAt = new Date().toISOString();
    writeStored(STORAGE_DB, state.db);
    if (options.silent !== true) toast('Informações salvas neste aparelho.');
    if (options.sync === true) pushRemote();
  }

  function forceSeedReload() {
    localStorage.removeItem(STORAGE_DB);
    state.db = loadDb();
    toast('Base restaurada da versão publicada.');
    navigate('home');
  }
  async function updatePublishedVersion() {
    toast('Buscando versão publicada...');
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map(r => r.update()));
      }
      if (navigator.onLine) await pullRemote(false);
      setTimeout(() => location.reload(), 700);
    } catch {
      toast('Não foi possível atualizar agora.');
    }
  }


  function toast(msg) {
    toastBox.textContent = msg;
    toastBox.classList.add('show');
    clearTimeout(toastBox._t);
    toastBox._t = setTimeout(() => toastBox.classList.remove('show'), 2600);
  }

  function setActiveNav(page) {
    $$('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.nav === page));
  }

  function navigate(page) {
    if (page !== state.page) state.lastPage = state.page;
    state.page = page;
    setActiveNav(['home','exercicios','harpa','congregacionais','comunicados'].includes(page) ? page : 'home');
    render();
    main.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function getCollection(name) {
    if (!Array.isArray(state.db[name])) state.db[name] = [];
    return state.db[name];
  }

  function allSongs() {
    return [...getCollection('harpa'), ...getCollection('congregacionais')].filter(x => x.ativo !== false);
  }

  function songLabel(item) {
    if (!item) return '';
    const num = item.numero ? String(item.numero).padStart(3, '0') + ' - ' : '';
    return `${num}${item.titulo || 'Sem título'}`;
  }

  function getItem(collection, id) {
    return getCollection(collection).find(x => String(x.id) === String(id));
  }

  function findSongByRef(ref) {
    if (!ref) return null;
    if (ref.id && ref.tipo) return getCollection(ref.tipo === 'harpa' ? 'harpa' : 'congregacionais').find(x => String(x.id) === String(ref.id));
    const q = normalize(ref.label || ref.titulo || ref.nome || ref);
    return allSongs().find(s => normalize(songLabel(s)).includes(q) || normalize(s.titulo).includes(q) || String(s.numero) === String(ref.numero));
  }

  function calcAge(dateStr) {
    if (!dateStr) return '';
    const d = new Date(`${dateStr}T00:00:00`);
    if (Number.isNaN(d.getTime())) return '';
    const now = new Date();
    let age = now.getFullYear() - d.getFullYear();
    const m = now.getMonth() - d.getMonth();
    if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age--;
    return age >= 0 ? age : '';
  }

  function dateBR(dateStr) {
    if (!dateStr) return 'A definir';
    const d = new Date(`${dateStr}T00:00:00`);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });
  }

  function isPlaceholderText(value) {
    const n = normalize(value);
    if (!strip(value)) return true;
    const compact = n.replace(/[\s.:;-]+/g, ' ').trim();
    return ['informe aqui', 'cadastre aqui', 'definir no admin', 'definir data', 'a definir'].includes(compact);
  }

  function cleanHomeText(value, fallback = '') {
    const raw = strip(value);
    if (!raw || isPlaceholderText(raw)) return fallback;
    const lines = raw.split('\n').map(line => strip(line)).filter(Boolean).filter(line => !isPlaceholderText(line));
    return lines.join('\n') || fallback;
  }

  function publicHomeValue(key, fallback = '') {
    const value = state.db.home?.[key];
    return cleanHomeText(value, fallback);
  }

  function publicHomeLines(key) {
    const value = publicHomeValue(key, '');
    return strip(value).split('\n').map(x => strip(x).replace(/^\d+[.)-]?\s*/, '')).filter(x => x && !isPlaceholderText(x));
  }

  function publicNextRehearsal() {
    const h = state.db.home || {};
    const date = isPlaceholderText(h.proximoEnsaioData) ? '' : dateBR(h.proximoEnsaioData);
    const time = isPlaceholderText(h.proximoEnsaioHora) ? '' : h.proximoEnsaioHora;
    const legacy = publicHomeValue('proximoEnsaio', '');
    return [date, time].filter(Boolean).join(' • ') || legacy || 'A definir';
  }

  function todayBirthdays() {
    const now = new Date();
    return getCollection('membros').filter(m => {
      if (!m.dataNascimento || m.ativo === false) return false;
      const d = new Date(`${m.dataNascimento}T00:00:00`);
      return d.getDate() === now.getDate() && d.getMonth() === now.getMonth();
    });
  }

  function render() {
    applyAppearance();
    if (state.page === 'home') return renderHome();
    if (state.page === 'search') { state.page = 'exercicios'; setActiveNav('exercicios'); return renderExercisesPage(); }
    if (state.page === 'harpa') return renderSongLibrary('harpa');
    if (state.page === 'congregacionais') return renderSongLibrary('congregacionais');
    if (state.page === 'exercicios') return renderExercisesPage();
    if (state.page === 'culto') return renderCulto();
    if (state.page === 'comunicados') return renderComunicados();
    if (state.page === 'more') return renderMore();
    if (state.page === 'admin') return renderAdmin();
    if (state.page === 'contato') return renderContato();
    if (state.page === 'membros-publico') return renderMembrosPublico();
    return renderHome();
  }

  function renderHome() {
    main.innerHTML = `
      <section class="card home-tabs-card home-only-tabs">
        <div class="section-title compact-title"><div><h2>Grupo Louvor V.M.A</h2><p>Abra rapidamente a área que precisa usar.</p></div></div>
        <div class="home-tab-list">
          ${homeTab('🗣','Exercícios vocais','Aquecimentos, exercícios vocais e áudios de estudo.','exercicios')}
          ${homeTab('H','Harpa','Lista organizada dos 640 hinos da Harpa Cristã.','harpa')}
          ${homeTab('♪','Congregacionais','Louvores congregacionais com letra, cifra e vídeo.','congregacionais')}
          ${homeTab('!','Avisos','Data, horário, escala e louvores do próximo compromisso.','comunicados')}
        </div>
      </section>`;
    wireGoButtons();
    showBirthdayPopupOnce();
  }

  function homeTab(ico, title, text, go) {
    return `<button class="home-tab-item" data-go="${html(go)}"><span class="home-tab-ico">${ico}</span><span><strong>${html(title)}</strong><small>${html(text)}</small></span><b>›</b></button>`;
  }

  function compactText(text, max = 120) {
    const clean = strip(text).replace(/\s+/g, ' ');
    return clean.length > max ? clean.slice(0, max - 1) + '…' : clean;
  }

  function renderHomeSetlist() {
    const official = getOfficialSetlist();
    if (official.length) {
      return `<div class="home-setlist">${official.slice(0, 8).map((s, i) => `<button class="setlist-mini" onclick="window.__openSongById && window.__openSongById('${html(s.tipo)}','${html(s.id)}')"><span>${String(i+1).padStart(2,'0')}</span><strong>${html(songLabel(s))}</strong><small>Tom ${html(s.tom || '—')}</small></button>`).join('')}</div>`;
    }
    const lines = publicHomeLines('louvoresEnsaio').slice(0, 10);
    if (!lines.length) return '<div class="empty">Nenhum louvor definido ainda. Cadastre no Admin &gt; Home ou Admin &gt; Culto.</div>';
    return `<div class="home-setlist">${lines.map((line, i) => `<div class="setlist-mini read-only"><span>${String(i+1).padStart(2,'0')}</span><strong>${html(line)}</strong></div>`).join('')}</div>`;
  }

  function quickCard(ico, title, text, go) {
    return `<button class="quick-card quick-${html(go)}" data-go="${html(go)}"><span class="ico">${ico}</span><span><strong>${html(title)}</strong><span>${html(text)}</span></span></button>`;
  }

  function infoCard(title, value, desc, color) {
    const colorClass = ['green','blue','gold','red','purple'].includes(color) ? color : 'blue';
    return `<article class="card info-card accent-${colorClass}"><span class="tag ${colorClass}">${html(title)}</span><h3>${html(value)}</h3><p>${html(desc)}</p></article>`;
  }

  function formatSetlistSummary() {
    const list = getOfficialSetlist();
    const count = list.length || publicHomeLines('louvoresEnsaio').length;
    if (!count) return 'A definir';
    return `${count} louvor${count > 1 ? 'es' : ''} escolhido${count > 1 ? 's' : ''}`;
  }

  function getSetlistMeta(song) {
    const raw = state.db.home?.setlistOficial || [];
    return raw.find(ref => sameSong(findSongByRef(ref), song)) || {};
  }

  function setlistMiniCard(song, index, entry = {}) {
    const meta = entry.meta || getSetlistMeta(song);
    const tipo = song.tipo === 'harpa' ? 'harpa' : 'congregacional';
    return `<button class="setlist-mini" onclick="window.__openSongById && window.__openSongById('${html(tipo)}','${html(song.id)}')"><span>${String(index+1).padStart(2,'0')}</span><strong>${html(songLabel(song))}</strong><small>Tom ${html(meta.tomCulto || song.tom || '—')} ${meta.status ? '• ' + html(meta.status) : ''}</small></button>`;
  }

  function buildWhatsAppMessage() {
    const h = state.db.home || {};
    const entries = getOfficialEntryList();
    const lines = [];
    lines.push('Paz do Senhor, Grupo Louvor V.M.A!');
    lines.push('');
    if (h.proximoEnsaioData || h.proximoEnsaioHora) lines.push(`Compromisso: ${h.proximoEnsaioTitulo || 'Ensaio/Culto'} - ${dateBR(h.proximoEnsaioData)} ${h.proximoEnsaioHora || ''}`.trim());
    if (h.proximoEnsaioLocal) lines.push(`Local: ${h.proximoEnsaioLocal}`);
    if (h.temaCulto) lines.push(`Tema: ${h.temaCulto}`);
    lines.push('');
    lines.push('Sequência:');
    if (entries.length) entries.forEach((entry, i) => lines.push(`${i+1}. ${songLabel(entry.song)} — Tom ${entry.meta.tomCulto || entry.song.tom || '—'}${entry.meta.vozPrincipal ? ' — ' + entry.meta.vozPrincipal : ''}`));
    else publicHomeLines('louvoresEnsaio').forEach((line, i) => lines.push(`${i+1}. ${line}`));
    if (h.escalaSemana) { lines.push(''); lines.push('Escala:'); lines.push(h.escalaSemana); }
    if (h.comunicadosImportantes) { lines.push(''); lines.push('Aviso:'); lines.push(h.comunicadosImportantes); }
    return lines.filter((line, i, arr) => !(line === '' && arr[i-1] === '')).join('\n');
  }

  function copyText(text) {
    if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text).then(() => toast('Mensagem copiada para o WhatsApp.')).catch(() => fallbackCopy(text));
    fallbackCopy(text);
  }

  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed'; ta.style.left = '-999px';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast('Mensagem copiada.'); } catch { toast('Não foi possível copiar automaticamente.'); }
    ta.remove();
  }

  function wireGoButtons() {
    $$('[data-go]').forEach(btn => btn.addEventListener('click', () => navigate(btn.dataset.go)));
  }

  document.addEventListener('click', (e) => {
    const linkBtn = e.target.closest?.('.open-link');
    if (!linkBtn) return;
    e.preventDefault();
    e.stopPropagation();
    openLinkInApp(linkBtn.dataset.url || linkBtn.getAttribute('href') || '');
  });

  const SEARCH_SCOPES = ['all:Tudo','harpa:Harpa','congregacionais:Congregacionais','exercicios:Exercícios','comunicados:Avisos'];

  function searchMarkup(prefix, initial = '', compact = false) {
    return `
      <section class="card search-card ${compact ? 'home-search-card' : ''}">
        <div class="section-title"><div><h2>Pesquisa rápida</h2><p>Digite número, título, trecho, tom, aviso, membro ou exercício.</p></div></div>
        <div class="searchbox"><input id="${prefix}Search" class="input" placeholder="Ex.: 15, alvo mais, culto, soprano..." value="${html(initial)}" ${compact ? '' : 'autofocus'} /><button class="primary" id="${prefix}BtnSearch">Buscar</button></div>
        <div class="chips" id="${prefix}ScopeChips">
          ${SEARCH_SCOPES.map(x=>{const [id,label]=x.split(':'); return `<button class="chip ${state.searchScope===id?'active':''}" data-scope="${id}">${label}</button>`}).join('')}
        </div>
      </section>
      <section id="${prefix}Results" class="card search-results-card"></section>`;
  }

  function wireSearch(prefix) {
    const input = $('#' + prefix + 'Search');
    const run = () => renderSearchResults(input.value, prefix + 'Results');
    input?.addEventListener('input', debounce(run, 120));
    input?.addEventListener('keydown', (e) => { if (e.key === 'Enter') openFirstResult(input.value); });
    $('#' + prefix + 'BtnSearch')?.addEventListener('click', run);
    $$('#' + prefix + 'ScopeChips .chip').forEach(c => c.addEventListener('click', () => { state.searchScope = c.dataset.scope; render(); }));
    renderSearchResults(input?.value || '', prefix + 'Results');
  }

  function renderSearch(initial = '') {
    main.innerHTML = searchMarkup('global', initial, false);
    wireSearch('global');
  }

  function searchableRecords() {
    const scopes = state.searchScope === 'all' ? ['harpa','congregacionais','exercicios','comunicados','notificacoes','membros','atalhos'] : (state.searchScope === 'comunicados' ? ['comunicados','notificacoes','atalhos'] : [state.searchScope]);
    const rows = [];
    scopes.forEach(col => {
      if (col === 'atalhos') {
        rows.push(
          { col, item: { id:'atalhos-comunicados', titulo:'Comunicados e avisos', texto:'avisos comunicado comunicados alerta importante ver página de comunicados' } },
          { col, item: { id:'atalhos-culto', titulo:'Louvores do compromisso', texto:'sequência louvores escala hinos escolhidos' } }
        );
      } else {
        getCollection(col).forEach(item => rows.push({ col, item }));
      }
    });
    return rows;
  }

  function itemText(col, item) {
    if (col === 'atalhos') return [item.titulo, item.texto].join(' ');
    if (col === 'membros') return [item.nomeCompleto, item.funcao, item.instrumento, item.classificacaoVocal].join(' ');
    if (col === 'exercicios') return [item.numero, item.titulo, item.descricao].join(' ');
    if (col === 'comunicados') return [item.titulo, item.mensagem, item.prioridade, 'aviso avisos comunicado comunicados'].join(' ');
    if (col === 'notificacoes') return [item.titulo, item.mensagem, item.tipo, item.data, item.hora, 'notificação notificações aviso avisos'].join(' ');
    return [item.numero, item.titulo, item.texto, item.cifra, item.tom, item.significado, item.observacoes, item.youtubeUrl].join(' ');
  }

  function searchRecords(query) {
    const q = normalize(query);
    if (!q) return [];
    return searchableRecords().filter(({ col, item }) => normalize(itemText(col, item)).includes(q) || String(item.numero || '') === strip(query)).slice(0, 80);
  }

  function renderSearchResults(query, targetId = 'searchResults') {
    const box = $('#' + targetId);
    if (!box) return;
    let results = [];
    const hasQuery = !!strip(query);
    if (hasQuery) {
      results = searchRecords(query);
    } else if (state.searchScope !== 'all') {
      results = searchableRecords().filter(({ item }) => item.ativo !== false);
    }
    if (!hasQuery && state.searchScope === 'all') {
      box.innerHTML = `<div class="empty">Escolha uma aba acima para visualizar a lista completa, ou digite algo para pesquisar em todo o app.</div>`;
      return;
    }
    if (!results.length) {
      box.innerHTML = `<div class="empty">${hasQuery ? `Nenhum resultado encontrado para “${html(query)}”.` : 'Nenhum item cadastrado nesta aba.'}</div>`;
      return;
    }
    const groups = groupBy(results, r => r.col);
    box.innerHTML = Object.entries(groups).map(([col, arr]) => `
      <div class="section-title"><div><h2>${COLLECTION_LABELS[col] || col}</h2><p>${hasQuery ? arr.length + ' resultado(s)' : arr.length + ' item(ns) cadastrados'}</p></div></div>
      <div class="browse-list">${arr.map(({ col, item }) => resultCard(col, item)).join('')}</div>
    `).join('');
    $$('.open-result', box).forEach(btn => btn.addEventListener('click', () => openRecord(btn.dataset.col, btn.dataset.id)));
  }

  function resultCard(col, item) {
    const title = col === 'atalhos' ? item.titulo : col === 'membros' ? item.nomeCompleto : col === 'exercicios' ? `${item.numero ? item.numero + ' - ' : ''}${item.titulo}` : col === 'comunicados' || col === 'notificacoes' ? item.titulo : songLabel(item);
    const detail = col === 'atalhos' ? 'Atalho direto para a área relacionada' : col === 'membros' ? `${item.funcao || ''} ${item.instrumento || ''} ${item.classificacaoVocal || ''}` : col === 'comunicados' || col === 'notificacoes' ? item.mensagem : col === 'exercicios' ? item.descricao : `Tom: ${item.tom || '—'} • ${item.categoria || ''}`;
    return `<article class="result-card"><div><strong>${html(title)}</strong><small>${html(detail).slice(0, 170)}</small><span class="tag">${html(COLLECTION_LABELS[col] || col)}</span></div><button class="secondary open-result" data-col="${col}" data-id="${html(item.id)}">Abrir</button></article>`;
  }

  function openFirstResult(query) {
    const first = searchRecords(query)[0];
    if (first) openRecord(first.col, first.item.id);
  }

  function openRecord(col, id) {
    if (col === 'atalhos') {
      if (id === 'atalhos-comunicados') return navigate('comunicados');
      if (id === 'atalhos-culto') return navigate('comunicados');
      return navigate('search');
    }
    const item = getItem(col, id);
    if (!item) return toast('Item não encontrado.');
    if (SONG_COLLECTIONS.includes(col)) return openSong(item);
    if (col === 'comunicados') return showNotice(item);
    if (col === 'notificacoes') return showNotification(item.titulo, item.mensagem || 'Notificação agendada.');
    if (col === 'membros') { navigate('membros-publico'); return; }
    if (col === 'exercicios') return showExercise(item);
  }


  function renderSongLibrary(collection) {
    const isHarpa = collection === 'harpa';
    const title = isHarpa ? 'Harpa Cristã' : 'Louvores Congregacionais';
    const subtitle = isHarpa ? 'Hinos com letra, cifra e recursos para músicos.' : 'Louvores do grupo com letra, cifra e vídeo de referência.';
    const list = getCollection(collection).filter(x => x.ativo !== false).sort((a,b) => String(a.numero || '').localeCompare(String(b.numero || ''), 'pt-BR', { numeric:true }) || String(a.titulo || '').localeCompare(String(b.titulo || ''), 'pt-BR'));
    main.innerHTML = `
      <section class="card library-hero">
        <div class="section-title"><div><h2>${html(title)}</h2><p>${html(subtitle)}</p></div></div>
        <div class="searchbox"><input class="input" id="librarySearch" placeholder="Pesquisar por número, título, trecho ou tom"><button class="primary" id="librarySearchBtn">Buscar</button></div>
      </section>
      <section class="card library-list-card"><div id="libraryList">${renderLibraryList(collection, list)}</div></section>`;
    const refresh = () => {
      const q = normalize($('#librarySearch')?.value || '');
      const raw = strip($('#librarySearch')?.value || '');
      const filtered = !q ? list : list.filter(s => normalize(itemText(collection, s)).includes(q) || String(s.numero || '') === raw);
      $('#libraryList').innerHTML = renderLibraryList(collection, filtered);
      bindLibraryList(collection);
    };
    $('#librarySearch')?.addEventListener('input', debounce(refresh, 120));
    $('#librarySearchBtn')?.addEventListener('click', refresh);
    bindLibraryList(collection);
  }

  function renderLibraryList(collection, rows) {
    if (!rows.length) return '<div class="empty">Nenhum item encontrado.</div>';
    return rows.map(song => `<article class="result-card library-song-card"><div><strong>${html(songLabel(song))}</strong><small>Tom ${html(song.tom || '—')} • ${html(song.categoria || COLLECTION_LABELS[collection])}</small>${song.youtubeUrl ? '<span class="tag blue">YouTube</span>' : ''}${song.cifra ? '<span class="tag gold">Cifra</span>' : ''}</div><button class="primary open-library-song" data-id="${html(song.id)}">Abrir</button></article>`).join('');
  }

  function bindLibraryList(collection) {
    $$('.open-library-song').forEach(btn => btn.addEventListener('click', () => {
      const item = getItem(collection, btn.dataset.id);
      if (item) openSong(item, { context:'collection' });
    }));
  }

  function renderExercisesPage() {
    const list = getCollection('exercicios').filter(x => x.ativo !== false).sort((a,b) => String(a.numero || '').localeCompare(String(b.numero || ''), 'pt-BR', { numeric:true }) || String(a.titulo || '').localeCompare(String(b.titulo || ''), 'pt-BR'));
    main.innerHTML = `
      <section class="card library-hero">
        <div class="section-title"><div><h2>Exercícios vocais</h2><p>Aquecimentos, estudos e materiais de apoio.</p></div></div>
        <div class="searchbox"><input class="input" id="exerciseSearch" placeholder="Pesquisar exercício"><button class="primary" id="exerciseSearchBtn">Buscar</button></div>
      </section>
      <section class="card library-list-card"><div id="exerciseList">${renderExerciseList(list)}</div></section>`;
    const refresh = () => {
      const q = normalize($('#exerciseSearch')?.value || '');
      const filtered = !q ? list : list.filter(e => normalize(itemText('exercicios', e)).includes(q));
      $('#exerciseList').innerHTML = renderExerciseList(filtered);
      bindExercisesList();
    };
    $('#exerciseSearch')?.addEventListener('input', debounce(refresh, 120));
    $('#exerciseSearchBtn')?.addEventListener('click', refresh);
    bindExercisesList();
  }

  function renderExerciseList(rows) {
    if (!rows.length) return '<div class="empty">Nenhum exercício cadastrado.</div>';
    return rows.map(e => `<article class="result-card library-song-card"><div><strong>${html(e.numero ? e.numero + ' - ' : '')}${html(e.titulo || 'Exercício')}</strong><small>${html(compactText(e.descricao || '', 110))}</small>${e.audioUrl ? '<span class="tag blue">Áudio/Vídeo</span>' : ''}</div><button class="primary open-exercise" data-id="${html(e.id)}">Abrir</button></article>`).join('');
  }

  function bindExercisesList() {
    $$('.open-exercise').forEach(btn => btn.addEventListener('click', () => showExercise(getItem('exercicios', btn.dataset.id))));
  }

  window.__openSongById = (tipo, id) => {
    const collection = tipo === 'harpa' ? 'harpa' : 'congregacionais';
    const item = getItem(collection, id);
    if (item) openSong(item);
  };

  function renderCulto() {
    const entries = getOfficialEntryList();
    const favs = getFavorites().map(findSongByRef).filter(Boolean);
    const h = state.db.home || {};
    main.innerHTML = `
      <section class="card v30-culto-hero">
        <div class="section-title"><div><h2>Louvores do compromisso</h2><p>Sequência, letra, cifra e observações em uma tela limpa.</p></div><button class="secondary" id="copyWhatsApp">Copiar WhatsApp</button></div>
        <div class="v30-culto-summary">
          <article><span>Compromisso</span><strong>${html(h.proximoEnsaioTitulo || 'Compromisso')}</strong><small>${html(publicNextRehearsal())}</small></article>
          <article><span>Local</span><strong>${html(h.proximoEnsaioLocal || 'A definir')}</strong><small>${html(h.temaCulto || 'Tema a definir')}</small></article>
          <article><span>Status</span><strong>${html(entries.length ? entries.length + ' louvor(es)' : 'A definir')}</strong><small>Sequência oficial do dia</small></article>
        </div>
      </section>
      <section class="card">
        <div class="section-title"><div><h2>Sequência oficial</h2><p>Toque em Abrir para entrar direto no louvor. Use ▶ para seguir a ordem.</p></div></div>
        <div class="v30-setlist-list">${entries.length ? entries.map((entry,i)=>setlistCard(entry.song,i,'official',entry.meta)).join('') : '<div class="empty">A sequência oficial ainda não foi definida pelo Admin.</div>'}</div>
      </section>
      <section class="card">
        <div class="section-title"><div><h2>Favoritos</h2><p>Sequência pessoal deste aparelho.</p></div><button class="secondary" id="clearFavs">Limpar favoritos</button></div>
        <div>${favs.length ? favs.map((s,i)=>setlistCard(s,i,'favorites',getSetlistMeta(s))).join('') : '<div class="empty">Abra um hino ou louvor e toque em ☆ para criar sua sequência pessoal.</div>'}</div>
      </section>`;
    $$('.open-song').forEach(btn => btn.addEventListener('click', () => openSong(findSongByRef({ id: btn.dataset.id, tipo: btn.dataset.tipo }), { context: btn.dataset.context || 'official' })));
    $('#clearFavs')?.addEventListener('click', () => { writeStored(STORAGE_FAV, []); renderCulto(); toast('Favoritos limpos.'); });
    $('#copyWhatsApp')?.addEventListener('click', () => copyText(buildWhatsAppMessage()));
  }

  function getOfficialSetlist() {
    return getOfficialEntryList().map(entry => entry.song);
  }

  function getOfficialEntryList() {
    const raw = state.db.home?.setlistOficial || [];
    const fromArray = raw.map((ref, index) => {
      const song = findSongByRef(ref);
      return song ? { song, meta: { ...ref }, index } : null;
    }).filter(Boolean);
    if (fromArray.length) return fromArray;
    const lines = publicHomeLines('louvoresEnsaio');
    return lines.map((line, index) => {
      const song = findSongByRef(line);
      return song ? { song, meta: { label: line }, index } : null;
    }).filter(Boolean);
  }

  function setlistCard(song, index, context = 'official', meta = {}) {
    const tipo = song.tipo === 'harpa' ? 'harpa' : 'congregacional';
    const status = meta.status || 'Preparar';
    const tom = meta.tomCulto || song.tom || '—';
    return `<article class="result-card v30-setlist-card"><div><span class="tag">${String(index+1).padStart(2,'0')}</span><strong>${html(songLabel(song))}</strong><small>Tom: ${html(tom)} • ${html(meta.vozPrincipal || song.categoria || '')}</small>${meta.observacao ? `<p class="v30-card-note">${html(meta.observacao)}</p>` : ''}<span class="tag ${status === 'Pronto' ? 'green' : status === 'Preparar' ? 'red' : 'blue'}">${html(status)}</span></div><button class="primary open-song" data-id="${html(song.id)}" data-tipo="${tipo}" data-context="${html(context)}">Abrir</button></article>`;
  }

  function getFavorites() { return readStored(STORAGE_FAV, []); }
  function isFavorite(song) { return getFavorites().some(f => f.id === song.id && f.tipo === song.tipo); }
  function toggleFavorite(song) {
    const favs = getFavorites();
    const exists = isFavorite(song);
    const next = exists ? favs.filter(f => !(f.id === song.id && f.tipo === song.tipo)) : [...favs, { id: song.id, tipo: song.tipo, label: songLabel(song), addedAt: new Date().toISOString() }];
    writeStored(STORAGE_FAV, next);
    toast(exists ? 'Removido dos favoritos.' : 'Adicionado à sequência pessoal.');
    if (state.song?.id === song.id) updateSongFavoriteButton();
  }

  function renderComunicados() {
    const h = state.db.home || {};
    const next = publicNextRehearsal();
    const local = publicHomeValue('proximoEnsaioLocal', 'Templo - Vila Maria Augusta');
    const titulo = publicHomeValue('proximoEnsaioTitulo', 'Próximo compromisso');
    const escala = publicHomeValue('escalaSemana', 'Escala ainda não definida.');
    const comunicado = publicHomeValue('comunicadosImportantes', 'Nenhum aviso importante no momento.');
    const entries = getOfficialEntryList();
    main.innerHTML = `
      <section class="card avisos-clean-v31">
        <div class="section-title"><div><h2>Avisos</h2><p>Data, horário, louvores e escala sem informações repetidas.</p></div><button class="secondary" id="enableNotif2">Ativar notificações</button></div>
        <div class="avisos-summary-list">
          <article><span>Compromisso</span><strong>${html(titulo)}</strong><small>${html(next)}${local ? ' • ' + html(local) : ''}</small></article>
          <article><span>Aviso</span><div class="aviso-message">${richText(comunicado)}</div></article>
        </div>
      </section>
      <section class="card avisos-clean-v31">
        <div class="section-title"><div><h2>Louvores</h2><p>Sequência definida pelo Admin para o próximo culto ou ensaio.</p></div></div>
        <div class="v30-setlist-list">${entries.length ? entries.map((entry,i)=>setlistCard(entry.song,i,'official',entry.meta)).join('') : '<div class="empty">Nenhum louvor definido ainda.</div>'}</div>
      </section>
      <section class="card avisos-clean-v31">
        <div class="section-title"><div><h2>Escala</h2><p>Quem canta, toca e apoia.</p></div></div>
        ${formatScaleNotice(escala)}
      </section>
      <div class="home-admin-line"><button class="ghost" data-go="admin">Admin</button></div>`;
    wireGoButtons();
    $$('.open-song').forEach(btn => btn.addEventListener('click', () => openSong(findSongByRef({ id: btn.dataset.id, tipo: btn.dataset.tipo }), { context: btn.dataset.context || 'official' })));
    $('#enableNotif2')?.addEventListener('click', enableNotifications);
  }

  function formatScaleNotice(text) {
    const lines = String(text || '').split('\n').map(x => strip(x)).filter(Boolean);
    if (!lines.length || isPlaceholderText(text)) return '<div class="empty compact-empty">Escala ainda não definida.</div>';
    return `<div class="scale-notice-list">${lines.map(line => {
      const cleaned = line.replace(/^[-•*]+\s*/, '').trim();
      const parts = cleaned.split(':');
      if (parts.length > 1) return `<p><strong>${html(parts.shift().trim())}:</strong> ${html(parts.join(':').trim())}</p>`;
      return `<p>${html(cleaned)}</p>`;
    }).join('')}</div>`;
  }

  function formatAvisosSetlist() {
    const list = getOfficialSetlist();
    if (list.length) {
      return `<div class="avisos-setlist-mini">${list.slice(0, 8).map((s, i) => `<button class="setlist-mini" onclick="window.__openSongById && window.__openSongById('${html(s.tipo)}','${html(s.id)}')"><span>${String(i+1).padStart(2,'0')}</span><strong>${html(songLabel(s))}</strong><small>Tom ${html(s.tom || '—')}</small></button>`).join('')}</div><button class="secondary" data-go="culto">Abrir sequência completa</button>`;
    }
    const lines = publicHomeLines('louvoresEnsaio').slice(0, 8);
    if (!lines.length) return '<div class="empty compact-empty">Nenhum louvor definido.</div>';
    return `<div class="scale-notice-list">${lines.map((line, i) => `<p><strong>${String(i+1).padStart(2,'0')}.</strong> ${html(line)}</p>`).join('')}</div><button class="secondary" data-go="culto">Abrir sequência</button>`;
  }

  function noticeCard(c) {
    return `<article class="notice-card ${html(c.prioridade || 'normal')}"><span class="tag ${c.prioridade === 'urgente' ? 'red' : c.prioridade === 'importante' ? '' : 'blue'}">${html(c.prioridade || 'normal')}</span><h3>${html(c.titulo)}</h3><small>${html(c.data ? dateBR(c.data) : 'Sem data')}</small><p>${nl2br(c.mensagem || '')}</p><button class="secondary open-notice" data-id="${html(c.id)}">Ler</button></article>`;
  }

  function renderNotificationsList() {
    const list = getCollection('notificacoes').filter(n => n.ativo !== false).sort((a,b)=>String(a.data+a.hora).localeCompare(String(b.data+b.hora)));
    if (!list.length) return '<div class="empty">Nenhuma notificação agendada.</div>';
    return list.map(n => `<article class="result-card"><div><strong>${html(n.titulo)}</strong><small>${html(dateBR(n.data))} ${html(n.hora || '')} • ${html(n.tipo || 'comunicado')}</small><span class="tag">${html(n.mensagem || '').slice(0,120)}</span></div></article>`).join('');
  }

  function renderMore() {
    main.innerHTML = `
      <section class="card">
        <div class="section-title"><div><h2>Mais opções</h2><p>Informações do aplicativo e acesso administrativo.</p></div></div>
        <div class="grid grid-2">
          <button class="quick-card" data-go="contato"><span class="ico">☎</span><span><strong>Contato</strong><span>Endereço e informações da igreja</span></span></button>
          <button class="quick-card" data-go="membros-publico"><span class="ico">♪</span><span><strong>Equipe</strong><span>Visual dos membros do louvor</span></span></button>

        </div>
      </section>`;
    wireGoButtons();
  }

  function renderContato() {
    const i = state.db.igreja || {};
    main.innerHTML = `<section class="card"><div class="section-title"><div><h2>Contato</h2><p>${html(i.denominacao)} • ${html(i.nome)}</p></div></div><p><strong>Ministério:</strong> ${html(i.ministerio || '')}</p><p><strong>Endereço:</strong> ${html(i.endereco || 'Definir no Admin')}</p><p><strong>Telefone:</strong> ${html(i.telefone || '—')}</p><p><strong>WhatsApp:</strong> ${html(i.whatsapp || '—')}</p><p><strong>E-mail:</strong> ${html(i.email || '—')}</p>${i.mapaUrl ? `<p><a class="primary" href="${html(i.mapaUrl)}" target="_blank" rel="noopener">Abrir mapa</a></p>` : ''}</section>`;
  }

  function renderMembrosPublico() {
    const membros = getCollection('membros').filter(m => m.ativo !== false);
    main.innerHTML = `<section class="card"><div class="section-title"><div><h2>Equipe do louvor</h2><p>Visual simples para identificação dos integrantes.</p></div></div><div class="member-grid">${membros.length ? membros.map(memberCard).join('') : '<div class="empty">Nenhum membro cadastrado.</div>'}</div></section>`;
  }

  function memberCard(m) {
    const age = calcAge(m.dataNascimento);
    const avatar = m.fotoUrl ? `<img class="avatar" src="${html(m.fotoUrl)}" alt="Foto de ${html(m.nomeCompleto)}">` : `<div class="avatar">${html((m.nomeCompleto || '?').slice(0,1).toUpperCase())}</div>`;
    return `<article class="member-card">${avatar}<div><strong>${html(m.nomeCompleto || 'Sem nome')}</strong><small>${age ? age + ' anos • ' : ''}${html(m.funcao || '')}</small><br><span class="tag">${html(m.instrumento || m.classificacaoVocal || 'Louvor')}</span></div></article>`;
  }

  function showNotice(c) {
    if (!c) return;
    const body = c.mensagem || '';
    openModal(`<div class="modal-card"><div class="section-title"><div><h2>${html(c.titulo)}</h2><p>${html(c.data ? dateBR(c.data) : '')} • ${html(c.prioridade || '')}</p></div><button class="icon-btn close-modal">×</button></div><p>${richText(body)}</p>${linkPreviews(body, c.titulo || 'Comunicado')}</div>`);
  }

  function showExercise(e) {
    if (!e) return;
    const desc = e.descricao || '';
    const media = e.audioUrl ? `<div class="exercise-media">${mediaPreview(e.audioUrl, e.titulo || 'Exercício vocal')}<div class="btn-row"><button class="secondary open-link" data-url="${html(e.audioUrl)}">Abrir link dentro do app</button><a class="ghost" href="${html(e.audioUrl)}" target="_blank" rel="noopener">Abrir fora</a></div></div>` : '<div class="empty">Sem áudio ou vídeo cadastrado.</div>';
    openModal(`<div class="modal-card modal-media"><div class="section-title"><div><h2>${html(e.numero ? e.numero + ' - ' : '')}${html(e.titulo || 'Exercício vocal')}</h2><p>Exercício vocal</p></div><button class="icon-btn close-modal">×</button></div><p>${richText(desc)}</p>${linkPreviews(desc, e.titulo || 'Exercício vocal')}${media}</div>`);
  }

  function openModal(content) {
    modal.hidden = false;
    modal.innerHTML = content;
    modal.addEventListener('click', modalOutsideClose);
    $('.close-modal', modal)?.addEventListener('click', closeModal);
  }

  function modalOutsideClose(e) { if (e.target === modal) closeModal(); }
  function closeModal() { modal.hidden = true; modal.innerHTML = ''; modal.removeEventListener('click', modalOutsideClose); }

  function openSong(song, opts = {}) {
    if (!song) return toast('Louvor não encontrado.');
    state.song = song;
    state.songTab = opts.tab || 'letra';
    state.songMode = state.songMode === 'musico' ? 'musico' : 'cantor';
    state.songNavContext = opts.context || inferSongContext(song);
    state.songControlsOpen = false;
    state.songEditingMusician = false;
    state.songDraft = '';
    state.transpose = 0;
    renderSongOverlay();
  }

  function songType(song) {
    if (!song) return '';
    if (song.tipo) return song.tipo === 'harpa' ? 'harpa' : 'congregacional';
    const cat = normalize(song.categoria || '');
    return cat.includes('harpa') ? 'harpa' : 'congregacional';
  }

  function sameSong(a, b) {
    if (!a || !b) return false;
    const aType = songType(a), bType = songType(b);
    if (String(a.id) === String(b.id) && (!aType || !bType || aType === bType)) return true;
    const aNum = strip(a.numero), bNum = strip(b.numero);
    if (aNum && bNum && aNum === bNum && (!aType || !bType || aType === bType)) return true;
    return normalize(songLabel(a)) === normalize(songLabel(b));
  }

  function inferSongContext(song) {
    const official = getOfficialSetlist();
    if (official.some(s => sameSong(s, song))) return 'official';
    const favs = getFavorites().map(findSongByRef).filter(Boolean);
    if (favs.some(s => sameSong(s, song))) return 'favorites';
    return 'collection';
  }

  function renderSongOverlay() {
    const song = state.song;
    if (!song) return;
    stopSongAutoScroll();
    const meta = getSetlistMeta(song);
    const view = document.createElement('div');
    view.className = 'song-view v30-song-view v31-song-view horizontal-controls';
    view.id = 'songView';
    view.innerHTML = `
      <header class="song-top">
        <button class="icon-btn" id="closeSong">×</button>
        <div class="song-title"><h1>${html(songLabel(song))}</h1><div class="meta"><span class="tag">${html(song.categoria || (song.tipo === 'harpa' ? 'Harpa Cristã' : 'Congregacional'))}</span><span class="tag green">Tom: ${html(getTransposedKey(meta.tomCulto || song.tom || '—', state.transpose))}</span>${meta.status ? `<span class="tag blue">${html(meta.status)}</span>` : ''}</div></div>
        <button class="icon-btn" id="favSong" title="Favoritar">${isFavorite(song) ? '★' : '☆'}</button>
      </header>
      <div class="song-body">
        <section class="song-content"><div class="song-actionbar" aria-label="Controles rápidos do louvor">${songActionBar()}</div><div class="toolbar song-mode-tabs">${modeButtons()}</div>${meta.observacao ? `<div class="v30-song-note"><strong>Observação:</strong> ${html(meta.observacao)}</div>` : ''}<div class="song-panel ${modeClass()}">${songPanel()}</div></section>
      </div>
      <div class="song-autoscroll" aria-label="Controle de rolagem automática">
        <span class="auto-animal" aria-hidden="true">🐢</span>
        <input id="autoScrollRange" class="auto-range" type="range" min="0" max="100" step="1" value="0" aria-label="Velocidade da rolagem automática do louvor" />
        <strong id="autoScrollValue" class="auto-value">0%</strong>
        <span class="auto-animal" aria-hidden="true">🐇</span>
      </div>`;
    const old = $('#songView');
    if (old) old.remove();
    document.body.appendChild(view);
    document.documentElement.style.setProperty('--font', state.fontSize + 'px');
    $('#closeSong').addEventListener('click', closeSong);
    $('#favSong').addEventListener('click', () => toggleFavorite(song));
    $$('.mode-btn', view).forEach(b => b.addEventListener('click', () => { state.songMode = b.dataset.mode; state.songEditingMusician = false; renderSongOverlay(); }));
    $('#fontMinus')?.addEventListener('click', () => changeFont(-1));
    $('#fontPlus')?.addEventListener('click', () => changeFont(1));
    $('#transposeDown')?.addEventListener('click', () => { state.transpose--; renderSongOverlay(); });
    $('#transposeUp')?.addEventListener('click', () => { state.transpose++; renderSongOverlay(); });
    $('#prevFav')?.addEventListener('click', () => openNeighbor(-1));
    $('#nextFav')?.addEventListener('click', () => openNeighbor(1));
    $('#songYoutube')?.addEventListener('click', () => openSongYoutube(song));
    $('#editMusician')?.addEventListener('click', () => { state.songEditingMusician = true; state.songDraft = song.cifra || ''; renderSongOverlay(); setTimeout(() => $('#musicianEditor')?.focus(), 80); });
    $('#saveMusician')?.addEventListener('click', () => saveMusicianEdit());
    $('#cancelMusician')?.addEventListener('click', () => { state.songEditingMusician = false; state.songDraft = ''; renderSongOverlay(); });
    setupSongAutoScroll(view);
  }

  function songYoutubeLink(song) {
    return cleanUrl(song?.youtubeUrl || song?.videoUrl || song?.linkYoutube || song?.linkVideo || '');
  }

  function openSongYoutube(song) {
    const url = songYoutubeLink(song);
    if (!url) return toast('Nenhum vídeo do YouTube cadastrado para este louvor.');
    openModal(`<div class="modal-card modal-media song-reference-modal"><div class="section-title"><div><h2>Vídeo de referência</h2><p>${html(songLabel(song))}</p></div><button class="icon-btn close-modal">×</button></div>${mediaPreview(url, songLabel(song))}<div class="btn-row"><button class="secondary open-link" data-url="${html(url)}">Abrir dentro do app</button><a class="ghost" href="${html(youtubeWatchUrl(url))}" target="_blank" rel="noopener">Abrir no YouTube</a></div></div>`);
  }


  function closeSong() { stopSongAutoScroll(); $('#songView')?.remove(); state.song = null; }
  function updateSongFavoriteButton() { const b = $('#favSong'); if (b && state.song) b.textContent = isFavorite(state.song) ? '★' : '☆'; }
  function changeFont(delta) { state.fontSize = Math.max(14, Math.min(30, state.fontSize + delta)); localStorage.setItem(STORAGE_FONT, state.fontSize); document.documentElement.style.setProperty('--font', state.fontSize + 'px'); }

  function stopSongAutoScroll() {
    if (state.autoScrollFrame) cancelAnimationFrame(state.autoScrollFrame);
    state.autoScrollFrame = null;
    state.autoScrollPercent = 0;
    const range = $('#autoScrollRange');
    const label = $('#autoScrollValue');
    if (range) range.value = '0';
    if (label) label.textContent = '0%';
  }

  function setupSongAutoScroll(view) {
    const range = $('#autoScrollRange', view);
    const label = $('#autoScrollValue', view);
    const scrollEl = $('.song-content', view);
    if (!range || !label || !scrollEl) return;

    let lastTime = 0;
    const updateLabel = () => { label.textContent = `${Math.round(Number(range.value) || 0)}%`; };

    function tick(now) {
      if (!state.autoScrollPercent || !scrollEl.isConnected) {
        state.autoScrollFrame = null;
        return;
      }
      if (!lastTime) lastTime = now;
      const seconds = Math.min(0.08, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      const maxScroll = Math.max(0, scrollEl.scrollHeight - scrollEl.clientHeight);
      if (maxScroll <= 0 || scrollEl.scrollTop >= maxScroll - 2) {
        stopSongAutoScroll();
        return;
      }
      const speed = 12 + (Number(state.autoScrollPercent) * 2.2);
      scrollEl.scrollTop = Math.min(maxScroll, scrollEl.scrollTop + (speed * seconds));
      state.autoScrollFrame = requestAnimationFrame(tick);
    }

    range.addEventListener('input', () => {
      state.autoScrollPercent = Math.max(0, Math.min(100, Number(range.value) || 0));
      updateLabel();
      if (state.autoScrollPercent <= 0) {
        stopSongAutoScroll();
        return;
      }
      if (!state.autoScrollFrame) {
        lastTime = 0;
        state.autoScrollFrame = requestAnimationFrame(tick);
      }
    });
    updateLabel();
  }

  function modeButtons() {
    return ['cantor:Cantor','musico:Músico'].map(x => { const [id,label] = x.split(':'); return `<button class="mode-btn ${state.songMode === id ? 'active' : ''}" data-mode="${id}">${label}</button>`; }).join('');
  }


  function songActionBar() {
    const musician = state.songMode === 'musico';
    const transposeButtons = musician ? `<button class="song-control-btn is-transpose" id="transposeDown" title="Descer tom" aria-label="Descer tom">♭</button><button class="song-control-btn is-transpose" id="transposeUp" title="Subir tom" aria-label="Subir tom">♯</button>` : '';
    return `<div class="control-group nav-group"><button class="song-control-btn is-nav" id="prevFav" title="Louvor anterior" aria-label="Louvor anterior">‹</button></div><div class="control-group main-group"><button class="song-control-btn" id="fontMinus" title="Diminuir letra" aria-label="Diminuir letra">A−</button><button class="song-control-btn" id="fontPlus" title="Aumentar letra" aria-label="Aumentar letra">A+</button>${transposeButtons}<button class="song-control-btn is-media" id="songYoutube" title="Vídeo de referência" aria-label="Abrir vídeo de referência do YouTube">🎥</button></div><div class="control-group nav-group"><button class="song-control-btn is-nav" id="nextFav" title="Próximo louvor" aria-label="Próximo louvor">›</button></div>`;
  }
  function modeClass() { return `mode-${state.songMode}`; }
  function tabLabel(t) { return ({ letra:'Letra', cifra:'Cifra', tom:'Tom', significado:'Signif.', melodia:'Melodia', info:'Info' }[t] || t); }

  function songPanel() {
    const s = state.song;
    if (state.songTab === 'letra') return renderLyricWithChords(s);
    if (state.songTab === 'cifra') return renderMusicianPanel(s, true);
    if (state.songTab === 'tom') return `<h2>Tom</h2><p style="font-size:2rem;font-weight:900">${html(getTransposedKey(getSetlistMeta(s).tomCulto || s.tom || 'Não definido', state.transpose))}</p><p>Use ♭ ou ♯ para transpor a cifra durante o ensaio.</p>`;
    if (state.songTab === 'significado') return `<h2>Significado / mensagem</h2>${s.significado ? `<p class="lyric">${richText(s.significado)}</p>${linkPreviews(s.significado, s.titulo || 'Significado')}` : '<div class="empty">Ainda não há significado cadastrado para este louvor.</div>'}`;
    if (state.songTab === 'melodia') return `<h2>Melodia</h2>${s.audioUrl ? `${mediaPreview(s.audioUrl, s.titulo || 'Melodia')}<div class="btn-row"><button class="secondary open-link" data-url="${html(s.audioUrl)}">Abrir link dentro do app</button><a class="ghost" href="${html(s.audioUrl)}" target="_blank" rel="noopener">Abrir fora</a></div>` : '<div class="empty">Nenhuma melodia/áudio cadastrada.</div>'}`;
    return `<h2>Informações</h2><p><strong>Categoria:</strong> ${html(s.categoria || '')}</p><p><strong>Fonte:</strong> ${richText(s.fonte || '')}</p>${linkPreviews(s.fonte || '', s.titulo || 'Fonte')}<p><strong>Observações:</strong><br>${richText(s.observacoes || '')}</p>${linkPreviews(s.observacoes || '', s.titulo || 'Observações')}`;
  }

  function renderMusicianPanel(song, force = false) {
    if (state.songMode !== 'musico' && !force) return renderLyricWithChords(song);
    if (state.songEditingMusician) {
      return `<div class="v30-edit-head"><h2>Campo Músico</h2><div class="btn-row"><button class="primary" id="saveMusician" title="Salvar cifra">💾</button><button class="secondary" id="cancelMusician">Cancelar</button></div></div><textarea id="musicianEditor" class="textarea musician-editor" spellcheck="false">${html(state.songDraft || song.cifra || '')}</textarea><p class="install-hint">As alterações ficam salvas no app e são enviadas para a nuvem quando o Firebase estiver configurado.</p>`;
    }
    const content = transposeCifra(song.cifra || '', state.transpose);
    return `<div class="v30-edit-head"><h2>Campo Músico</h2><div class="btn-row"><button class="secondary" id="editMusician" title="Editar cifra">✎</button></div></div>${content ? renderFormattedCifra(content) + linkPreviews(song.cifra, song.titulo || 'Cifra') : '<div class="empty">Nenhuma cifra cadastrada. Toque na caneta para adicionar.</div>'}`;
  }

  function renderFormattedCifra(text) {
    const lines = String(text || '').replace(/\r/g, '').split('\n');
    const out = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();
      if (!trimmed) { out.push('<div class="cifra-gap"></div>'); continue; }
      if (/^Tom\s*:/i.test(trimmed)) {
        const key = trimmed.replace(/^Tom\s*:\s*/i, '');
        out.push(`<div class="cifra-key"><span>Tom:</span><strong>${html(key)}</strong></div>`);
        continue;
      }
      const section = trimmed.match(/^\[[^\]]+\]/);
      if (section) {
        const rest = trimmed.slice(section[0].length).trim();
        out.push(`<div class="cifra-section"><span>${html(section[0])}</span>${rest ? `<pre class="cifra-line cifra-chords">${colorChordLine(rest)}</pre>` : ''}</div>`);
        continue;
      }
      if (looksLikeChordLine(line)) out.push(`<pre class="cifra-line cifra-chords">${colorChordLine(line)}</pre>`);
      else out.push(`<pre class="cifra-line cifra-lyric">${html(line)}</pre>`);
    }
    return `<div class="musician-smart">${out.join('')}</div>`;
  }

  function colorChordLine(line) {
    return html(line).replace(/\b([A-G](?:#|b)?(?:m|maj|min|dim|aug|sus|add|º|°)?\d*(?:\([^)]*\))?(?:\/[A-G](?:#|b)?)?)\b/g, '<span class="chord-token">$1</span>');
  }

  function saveMusicianEdit() {
    if (!state.song) return;
    const next = $('#musicianEditor')?.value ?? state.songDraft ?? '';
    const current = state.song.cifra || '';
    if (next !== current) {
      state.song.cifraHistorico = Array.isArray(state.song.cifraHistorico) ? state.song.cifraHistorico.slice(-4) : [];
      state.song.cifraHistorico.push({ data: new Date().toISOString(), cifra: current });
      state.song.cifra = next;
      state.song.cifraAtualizadaEm = new Date().toISOString();
      saveDb({ silent:true, sync:true });
      toast('Campo Músico salvo e sincronizado.');
    }
    state.songEditingMusician = false;
    state.songDraft = '';
    renderSongOverlay();
  }

  function renderLyricWithChords(song) {
    if (state.songMode === 'musico') return renderMusicianPanel(song);
    const lyricBlocks = splitBlocks(song.texto || song.letra || '');
    return `<div class="lyric lyric-cantor">${renderBlocks(lyricBlocks, [])}</div>`;
  }

  function renderBlocks(lyricBlocks, chordBlocks) {
    if (!lyricBlocks.length) return '<div class="empty">Letra não cadastrada.</div>';
    return lyricBlocks.map((block, i) => {
      const chords = chordBlocks[i] || '';
      return `<div class="block">${chords ? `<div class="chord-line">${html(chords)}</div>` : ''}${block.split('\n').map(line => `<div class="lyric-line">${html(line)}</div>`).join('')}</div>`;
    }).join('');
  }

  function splitBlocks(text) { return String(text || '').replace(/\r/g,'').split(/\n\s*\n+/).map(x => x.trim()).filter(Boolean); }

  const NOTES = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
  const FLATS = { Db:'C#', Eb:'D#', Gb:'F#', Ab:'G#', Bb:'A#' };
  function normalizeChordRoot(root) { return FLATS[root] || root; }
  function transposeRoot(root, step) {
    const base = normalizeChordRoot(root);
    const idx = NOTES.indexOf(base);
    if (idx < 0) return root;
    return NOTES[(idx + step % 12 + 12) % 12];
  }
  function transposeChord(chord, step) { return chord.replace(/^([A-G](?:#|b)?)/, (_, r) => transposeRoot(r, step)).replace(/\/([A-G](?:#|b)?)/, (_, r) => '/' + transposeRoot(r, step)); }
  function looksLikeChordLine(line) {
    const trimmed = String(line || '').trim();
    if (!trimmed) return false;
    if (/^Tom\s*:/i.test(trimmed)) return true;
    if (/^\[[^\]]+\]\s*([A-G][#b]?[\wº°+\-/()]*\s*)*$/i.test(trimmed)) return true;
    const tokens = trimmed.split(/\s+/).filter(Boolean);
    if (!tokens.length) return false;
    const chordTokens = tokens.filter(t => /^[A-G](?:#|b)?(?:m|maj|min|dim|aug|sus|add|º|°)?\d*(?:\([^)]*\))?(?:\/[A-G](?:#|b)?)?$/.test(t));
    return chordTokens.length >= Math.max(1, Math.ceil(tokens.length * .65));
  }

  function transposeCifra(text, step) {
    if (!step) return String(text || '');
    return String(text || '').split('\n').map(line => {
      if (!looksLikeChordLine(line)) return line;
      return line.replace(/\b([A-G](?:#|b)?(?:m|maj|min|dim|aug|sus|add|º|°)?\d*(?:\([^)]*\))?(?:\/[A-G](?:#|b)?)?)\b/g, m => transposeChord(m, step));
    }).join('\n');
  }
  function getTransposedKey(key, step) {
    const k = strip(key);
    if (!k || k === '—' || k.length > 8) return k;
    return transposeChord(k, step);
  }
  function openNeighbor(delta) {
    if (!state.song) return;
    const current = state.song;
    const official = getOfficialSetlist();
    const favs = getFavorites().map(findSongByRef).filter(Boolean);
    let list = [];
    let context = state.songNavContext || inferSongContext(current);

    // Prioridade: navegar pela sequência oficial do culto quando o louvor atual faz parte dela,
    // independentemente de ele também estar favoritado. Isso evita que as setas pulem para favoritos
    // ou para a lista geral durante a sequência do culto.
    if ((context === 'official' && official.length) || official.some(s => sameSong(s, current))) {
      list = official;
      context = 'official';
    } else if ((context === 'favorites' && favs.length) || favs.some(s => sameSong(s, current))) {
      list = favs;
      context = 'favorites';
    } else {
      const currentType = songType(current);
      const sameType = currentType ? allSongs().filter(s => songType(s) === currentType) : allSongs();
      list = sameType.sort((a,b) => String(a.numero || '').localeCompare(String(b.numero || ''), 'pt-BR', { numeric:true }) || String(a.titulo || '').localeCompare(String(b.titulo || ''), 'pt-BR'));
      context = 'collection';
    }

    if (!list.length) return toast('Nenhum louvor disponível.');
    const idx = list.findIndex(s => sameSong(s, current));
    const safeIdx = idx >= 0 ? idx : (delta > 0 ? -1 : 0);
    const next = list[(safeIdx + delta + list.length) % list.length];
    openSong(next, { context });
  }


  function renderAdmin() {
    if (!state.admin && !readStored(STORAGE_AUTH, false)) return renderLogin();
    state.admin = true;
    main.innerHTML = `<section class="admin-layout"><aside class="admin-menu">${adminMenu()}</aside><section id="adminContent" class="card"></section></section>`;
    $$('.admin-menu button').forEach(b => b.addEventListener('click', () => { state.adminPage = b.dataset.admin; updateAdminMenuActive(); renderAdminContent(); }));
    renderAdminContent();
  }

  function renderLogin() {
    main.innerHTML = `<section class="card" style="max-width:520px;margin:32px auto"><div class="section-title"><div><h2>Área administrativa</h2><p>Acesso restrito para cadastro e atualização do app.</p></div></div><label>Usuário<input class="input" id="loginUser" autocomplete="username"></label><br><br><label>Senha<input class="input" id="loginPass" type="password" autocomplete="current-password"></label><br><br><button class="primary" id="loginBtn">Entrar</button></section>`;
    $('#loginBtn').addEventListener('click', () => {
      const u = $('#loginUser').value.trim(); const p = $('#loginPass').value;
      const pass = localStorage.getItem('glvma-admin-pass') || DEFAULT_ADMIN.pass;
      if (u === DEFAULT_ADMIN.user && p === pass) { state.admin = true; writeStored(STORAGE_AUTH, true); renderAdmin(); }
      else toast('Usuário ou senha incorretos.');
    });
  }

  function adminMenu() {
    const pages = [['avisos','Avisos'],['louvores','Louvores'],['membros','Membros'],['exercicios','Exercícios vocais'],['senha','Senha'],['sair','Sair']];
    return pages.map(([id,label]) => `<button class="secondary ${state.adminPage===id?'active':''}" data-admin="${id}">${label}</button>`).join('');
  }


  function updateAdminMenuActive() {
    $$('.admin-menu button').forEach(b => {
      const active = b.dataset.admin === state.adminPage;
      b.classList.toggle('active', active);
      if (active) {
        b.setAttribute('aria-current', 'page');
        b.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      } else b.removeAttribute('aria-current');
    });
  }

  function renderAdminContent() {
    const box = $('#adminContent'); if (!box) return;
    if (state.adminPage === 'sair') { state.admin = false; localStorage.removeItem(STORAGE_AUTH); navigate('home'); return; }
    if (state.adminPage === 'avisos' || state.adminPage === 'home') return adminAvisos(box);
    if (state.adminPage === 'louvores') return adminLouvores(box);
    if (state.adminPage === 'exercicios') return adminCrud(box, 'exercicios', exerciseSchema());
    if (state.adminPage === 'membros') return adminCrud(box, 'membros', memberSchema());
    if (state.adminPage === 'senha') return adminSenha(box);
    return adminAvisos(box);
  }

  function songSchema(tipo) { return [
    ['numero','Número','text'], ['titulo','Título','text'], ['tom','Tom original','text'], ['categoria','Categoria','text'], ['texto','Campo Cantor - letra limpa','textarea'], ['cifra','Campo Músico - cifra completa','textarea'], ['significado','Significado / mensagem','textarea'], ['audioUrl','Link de melodia/áudio','text'], ['youtubeUrl','Link do YouTube para vídeo de referência','text'], ['observacoes','Observações para ensaio/músicos','textarea'], ['ativo','Ativo','checkbox']
  ]; }
  function exerciseSchema() { return [['numero','Número','text'],['titulo','Nome do exercício','text'],['descricao','Descrição','textarea'],['audioUrl','Link MP3/WebM','text'],['ativo','Ativo','checkbox']]; }
  function comunicadoSchema() { return [['titulo','Título','text'],['mensagem','Mensagem','textarea'],['data','Data','date'],['prioridade','Prioridade','select:normal|importante|urgente'],['ativo','Ativo','checkbox']]; }
  function notificationSchema() { return [['titulo','Título','text'],['mensagem','Mensagem','textarea'],['data','Data da notificação','date'],['hora','Horário','time'],['tipo','Tipo','select:comunicado|culto|ensaio|aniversário'],['ativo','Ativo','checkbox']]; }
  function memberSchema() { return [['nomeCompleto','Nome completo','text'],['dataNascimento','Data de nascimento','date'],['funcao','Função no grupo','text'],['fotoUrl','URL da foto','text'],['instrumento','Instrumento','text'],['classificacaoVocal','Classificação vocal','select:|Tenor|Barítono|Baixo|Soprano|Mezzo-soprano|Contralto'],['ativo','Ativo','checkbox']]; }

  function adminAvisos(box) {
    const h = state.db.home || (state.db.home = {});
    box.innerHTML = `
      <div class="section-title"><div><h2>Avisos</h2><p>Cadastre data, horário, local, escala e louvores do próximo compromisso.</p></div><button class="secondary" id="copyWhatsAppAdmin">Copiar WhatsApp</button></div>
      <div class="admin-clean-stack">
        <section class="admin-section-card accent-soft-green"><h3>Data e horário</h3><div class="form-grid">${field('proximoEnsaioTitulo','Culto ou ensaio','text',h.proximoEnsaioTitulo)}${field('proximoEnsaioData','Data','date',h.proximoEnsaioData)}${field('proximoEnsaioHora','Hora início','time',h.proximoEnsaioHora)}${field('proximoEnsaioFim','Hora fim','time',h.proximoEnsaioFim)}${field('proximoEnsaioLocal','Local','text',h.proximoEnsaioLocal)}</div></section>
        <section class="admin-section-card accent-soft-blue"><h3>Escala</h3>${field('escalaSemana','Escala completa','textarea',h.escalaSemana)}</section>
        <section class="admin-section-card accent-soft-red"><h3>Aviso principal</h3>${field('comunicadosImportantes','Mensagem de aviso','textarea',h.comunicadosImportantes)}</section>
        <section class="admin-section-card" id="adminSetlistBox"></section>
      </div>
      <div class="btn-row sticky-admin-actions"><button class="primary" id="saveHome">Salvar avisos</button><button class="secondary" data-go="comunicados">Ver Avisos</button><button class="secondary" id="exportJsonQuick">Backup</button></div>`;
    wireGoButtons();
    const homeKeys = ['escalaSemana','comunicadosImportantes','proximoEnsaioTitulo','proximoEnsaioData','proximoEnsaioHora','proximoEnsaioFim','proximoEnsaioLocal'];
    const captureHome = () => homeKeys.forEach(k => h[k] = $('#f_'+k)?.value || '');
    homeKeys.forEach(k => { const el = $('#f_'+k); el?.addEventListener('input', () => { captureHome(); autoCloudSave(); }); el?.addEventListener('change', () => { captureHome(); autoCloudSave(); }); });
    $('#saveHome').addEventListener('click', () => { captureHome(); saveDb({ sync:true }); toast('Avisos salvos.'); });
    $('#copyWhatsAppAdmin')?.addEventListener('click', () => { captureHome(); copyText(buildWhatsAppMessage()); });
    $('#exportJsonQuick')?.addEventListener('click', () => downloadFile(`backup-grupo-louvor-${Date.now()}.json`, JSON.stringify(state.db,null,2), 'application/json'));
    adminSetlist($('#adminSetlistBox'));
  }

  function adminHome(box) { return adminAvisos(box); }

  function adminLouvores(box) {
    const selected = box.dataset.louvorTab || 'harpa';
    box.innerHTML = `<div class="section-title"><div><h2>Louvores</h2><p>Inclua, pesquise, edite, exclua e salve hinos e louvores. O YouTube abre no player interno.</p></div></div><div class="admin-subtabs"><button class="secondary ${selected==='harpa'?'active':''}" data-ltab="harpa">Harpa</button><button class="secondary ${selected==='congregacionais'?'active':''}" data-ltab="congregacionais">Congregacionais</button></div><div id="adminLouvoresEditor"></div>`;
    $$('.admin-subtabs button', box).forEach(btn => btn.addEventListener('click', () => { box.dataset.louvorTab = btn.dataset.ltab; adminLouvores(box); }));
    const target = $('#adminLouvoresEditor', box);
    adminCrud(target, selected, songSchema(selected === 'harpa' ? 'harpa' : 'congregacional'));
  }

  function adminSetlist(box) {
    const songs = allSongs();
    const h = state.db.home || (state.db.home = {});
    const list = h.setlistOficial || (h.setlistOficial = getOfficialSetlist().map(s => ({id:s.id,tipo:s.tipo,label:songLabel(s),tom:s.tom||''})));
    const rows = list.map((ref, i) => ({ ref, song: findSongByRef(ref), i })).filter(x => x.song);
    box.innerHTML = `<div class="section-title"><div><h2>Louvores do compromisso</h2><p>Monte a ordem dos louvores, defina tom, quem puxa e observações.</p></div><button class="secondary" id="copySetlistWhatsApp">Copiar WhatsApp</button></div><div class="searchbox"><input class="input" id="setlistSearch" placeholder="Buscar hino/louvor para adicionar"><button class="primary" id="addSetlistFirst">Adicionar</button></div><div id="setlistResults"></div><h3>Selecionados</h3><div id="setlistCurrent">${rows.map(({ref, song, i})=>`<div class="data-row v30-admin-set-row"><span><strong>${i+1}. ${html(songLabel(song))}</strong><br><small>Tom original ${html(song.tom||'—')}</small></span><div class="v30-set-meta"><input class="input set-meta" data-i="${i}" data-k="tomCulto" placeholder="Tom culto" value="${html(ref.tomCulto || ref.tom || song.tom || '')}"><input class="input set-meta" data-i="${i}" data-k="vozPrincipal" placeholder="Quem puxa" value="${html(ref.vozPrincipal || '')}"><select class="select set-meta" data-i="${i}" data-k="status"><option ${!ref.status?'selected':''} value="">Status</option><option ${ref.status==='Preparar'?'selected':''}>Preparar</option><option ${ref.status==='Ensaiado'?'selected':''}>Ensaiado</option><option ${ref.status==='Pronto'?'selected':''}>Pronto</option></select><input class="input set-meta wide" data-i="${i}" data-k="observacao" placeholder="Observação: entrada, final, repetição..." value="${html(ref.observacao || '')}"></div><span class="btn-row"><button class="secondary move-set" data-dir="-1" data-i="${i}">↑</button><button class="secondary move-set" data-dir="1" data-i="${i}">↓</button><button class="danger remove-set" data-i="${i}">Remover</button></span></div>`).join('') || '<div class="empty">Nenhum louvor selecionado.</div>'}</div><br><button class="primary" id="saveSetlist">Salvar sequência</button>`;
    const renderResults = () => { const q = normalize($('#setlistSearch').value); $('#setlistResults').innerHTML = !q ? '' : songs.filter(s => normalize(songLabel(s)).includes(q) || String(s.numero) === strip($('#setlistSearch').value)).slice(0,10).map(s => `<button class="result-card add-set" data-id="${html(s.id)}" data-tipo="${html(s.tipo)}"><span><strong>${html(songLabel(s))}</strong><small>${html(s.categoria||'')} • Tom ${html(s.tom||'—')}</small></span><span class="tag">Adicionar</span></button>`).join(''); $$('.add-set').forEach(b => b.addEventListener('click', () => { const s = songs.find(x => x.id === b.dataset.id); if (s) { list.push({ id:s.id, tipo:s.tipo, label:songLabel(s), tom:s.tom||'', tomCulto:s.tom||'', status:'Preparar' }); saveDb({ silent:true }); adminSetlist(box); } })); };
    $('#setlistSearch').addEventListener('input', debounce(renderResults, 120));
    $('#addSetlistFirst').addEventListener('click', () => { const q=$('#setlistSearch').value; const s=searchRecords(q).find(r=>SONG_COLLECTIONS.includes(r.col))?.item; if(s){ list.push({id:s.id,tipo:s.tipo,label:songLabel(s),tom:s.tom||'',tomCulto:s.tom||'',status:'Preparar'}); saveDb({silent:true}); adminSetlist(box);} });
    $$('.set-meta').forEach(el => el.addEventListener('input', () => { const i = Number(el.dataset.i); if (list[i]) { list[i][el.dataset.k] = el.value; autoCloudSave(); } }));
    $$('.set-meta').forEach(el => el.addEventListener('change', () => { const i = Number(el.dataset.i); if (list[i]) { list[i][el.dataset.k] = el.value; autoCloudSave(); } }));
    $$('.move-set').forEach(b => b.addEventListener('click', () => { const i=Number(b.dataset.i), j=i+Number(b.dataset.dir); if (j<0 || j>=list.length) return; [list[i],list[j]]=[list[j],list[i]]; saveDb({ silent:true }); adminSetlist(box); }));
    $$('.remove-set').forEach(b => b.addEventListener('click', () => { const i=Number(b.dataset.i); list.splice(i,1); saveDb({ silent:true }); adminSetlist(box); }));
    $('#saveSetlist').addEventListener('click', () => saveDb({ sync:true }));
    $('#copySetlistWhatsApp')?.addEventListener('click', () => copyText(buildWhatsAppMessage()));
  }

  function adminCrud(box, collection, schema) {
    const arr = getCollection(collection);
    let editingId = box.dataset.editingId || '';
    const editing = arr.find(x => x.id === editingId) || null;
    box.innerHTML = `<div class="section-title"><div><h2>${COLLECTION_LABELS[collection]}</h2><p>Cadastre, edite e salve informações desta área.</p></div><button class="secondary" id="newItem">Novo</button></div><div class="grid grid-2 admin-editor-grid"><div class="admin-editor-card"><div class="form-grid">${schema.map(([key,label,type]) => field(key,label,type,editing?.[key])).join('')}</div><br><button class="primary" id="saveItem">${editing ? 'Atualizar' : 'Cadastrar'}</button></div><div><input class="input" id="adminFilter" placeholder="Pesquisar nesta área"><div class="data-list" id="adminList">${renderAdminList(collection, arr)}</div></div></div>`;
    $('#newItem').addEventListener('click', () => { box.dataset.editingId = ''; adminCrud(box, collection, schema); });
    $('#saveItem').addEventListener('click', async () => {
      const item = editing || { id: uid(collection), tipo: collection === 'harpa' ? 'harpa' : collection === 'congregacionais' ? 'congregacional' : collection };
      for (const [key,,type] of schema) item[key] = readField(key, type);
      if (!editing) arr.unshift(item);
      saveDb({ sync:true }); box.dataset.editingId = item.id; adminCrud(box, collection, schema);
    });
    $('#adminFilter').addEventListener('input', () => { const q = normalize($('#adminFilter').value); $('#adminList').innerHTML = renderAdminList(collection, arr.filter(x => normalize(itemText(collection, x)).includes(q))); bindAdminRows(box, collection, schema); });
    bindAdminRows(box, collection, schema);
  }

  function renderAdminList(collection, rows) {
    if (!rows.length) return '<div class="empty">Nenhum item cadastrado.</div>';
    return rows.map(item => `<div class="data-row"><span><strong>${html(collection === 'membros' ? item.nomeCompleto : collection === 'comunicados' || collection === 'notificacoes' ? item.titulo : collection === 'exercicios' ? (item.numero ? item.numero+' - ' : '') + item.titulo : songLabel(item))}</strong><br><small>${html(item.tom || item.funcao || item.data || item.prioridade || '')}</small></span><span class="btn-row"><button class="secondary edit-item" data-id="${html(item.id)}">Editar</button><button class="danger del-item" data-id="${html(item.id)}">Excluir</button></span></div>`).join('');
  }
  function bindAdminRows(box, collection, schema) {
    $$('.edit-item', box).forEach(b => b.addEventListener('click', () => { box.dataset.editingId = b.dataset.id; adminCrud(box, collection, schema); }));
    $$('.del-item', box).forEach(b => b.addEventListener('click', () => { if(confirm('Excluir este item?')){ state.db[collection] = getCollection(collection).filter(x => x.id !== b.dataset.id); saveDb({ sync:true }); adminCrud(box, collection, schema); } }));
  }

  function field(key, label, type, value='') {
    const full = type === 'textarea' ? 'full' : '';
    if (type === 'textarea') return `<label class="${full}">${html(label)}<textarea class="textarea" id="f_${key}">${html(value || '')}</textarea></label>`;
    if (type === 'checkbox') return `<label>${html(label)}<select class="select" id="f_${key}"><option value="true" ${value !== false ? 'selected' : ''}>Sim</option><option value="false" ${value === false ? 'selected' : ''}>Não</option></select></label>`;
    if (type.startsWith('select:')) { const opts = type.slice(7).split('|'); return `<label>${html(label)}<select class="select" id="f_${key}">${opts.map(o => `<option value="${html(o)}" ${String(value||'')===o?'selected':''}>${html(o || 'Selecionar')}</option>`).join('')}</select></label>`; }
    return `<label>${html(label)}<input class="input" id="f_${key}" type="${html(type)}" value="${html(value || '')}"></label>`;
  }
  function readField(key, type) { const v = $('#f_'+key)?.value ?? ''; if (type === 'checkbox') return v === 'true'; return v; }

  function adminAppearance(box) {
    const cfg = state.db.aparencia || (state.db.aparencia = {});
    box.innerHTML = `<div class="section-title"><div><h2>Aparência segura</h2><p>Personalize sem quebrar o layout responsivo do app.</p></div></div><div class="admin-home-tabs"><section class="admin-section-card"><h3>Cores e leitura</h3><div class="form-grid">${field('corPrincipal','Cor principal','color',cfg.corPrincipal || '#101827')}${field('corDestaque','Cor de destaque','color',cfg.corDestaque || '#c79737')}${field('alinhamentoCantor','Alinhamento do Campo Cantor','select:left|center|justify',cfg.alinhamentoCantor || 'left')}${field('modoMusico','Visual do Campo Músico','select:preservado|compacto',cfg.modoMusico || 'preservado')}</div></section><section class="admin-section-card"><h3>Módulos</h3><p>Para manter estabilidade, os módulos principais continuam fixos. Use esta área só para ajustes visuais seguros.</p></section></div><div class="btn-row sticky-admin-actions"><button class="primary" id="saveAppearance">Salvar aparência</button></div>`;
    $('#saveAppearance').addEventListener('click', () => { ['corPrincipal','corDestaque','alinhamentoCantor','modoMusico'].forEach(k => cfg[k] = $('#f_'+k)?.value || ''); applyAppearance(); saveDb({ sync:true }); });
  }

  function applyAppearance() {
    const cfg = state.db?.aparencia || {};
    if (cfg.corPrincipal) document.documentElement.style.setProperty('--brand', cfg.corPrincipal);
    if (cfg.corDestaque) document.documentElement.style.setProperty('--gold', cfg.corDestaque);
    document.body.dataset.cantorAlign = cfg.alinhamentoCantor || 'left';
    document.body.dataset.musicoMode = cfg.modoMusico || 'preservado';
  }

  function adminContato(box) {
    const i = state.db.igreja || (state.db.igreja = {});
    box.innerHTML = `<div class="section-title"><div><h2>Contato da igreja</h2><p>Informações que aparecem na página Contato.</p></div></div><div class="form-grid">${['app','nome','ministerio','denominacao','subtitulo','endereco','telefone','whatsapp','email','mapaUrl'].map(k=>field(k,k,'text',i[k])).join('')}</div><br><button class="primary" id="saveContact">Salvar contato</button>`;
    $('#saveContact').addEventListener('click', () => { ['app','nome','ministerio','denominacao','subtitulo','endereco','telefone','whatsapp','email','mapaUrl'].forEach(k => i[k] = $('#f_'+k).value); saveDb({ sync:true }); });
  }

  function adminBackup(box) {
    box.innerHTML = `<div class="section-title"><div><h2>Backup e sincronização</h2><p>Exporte os dados, gere seed-data.js ou envie para Firebase quando configurado.</p></div></div><div class="btn-row"><button class="primary" id="exportJson">Baixar backup JSON</button><button class="secondary" id="exportSeed">Gerar seed-data.js</button><button class="secondary" id="pushRemote">Enviar para nuvem</button><button class="secondary" id="pullRemote">Baixar da nuvem</button></div><br><textarea class="textarea" id="importText" placeholder="Cole um backup JSON aqui para importar"></textarea><br><br><button class="danger" id="importJson">Importar backup colado</button><p class="install-hint">Sem Firebase, alterações ficam no aparelho do admin. Com Firebase configurado, os usuários recebem os dados novos ao abrir com internet.</p>`;
    $('#exportJson').addEventListener('click', () => downloadFile(`backup-grupo-louvor-${Date.now()}.json`, JSON.stringify(state.db,null,2), 'application/json'));
    $('#exportSeed').addEventListener('click', () => downloadFile('seed-data.js', 'window.SEED_DB = '+JSON.stringify(state.db,null,2)+';\n', 'text/javascript'));
    $('#importJson').addEventListener('click', () => { try { state.db = JSON.parse($('#importText').value); saveDb(); renderAdmin(); } catch { toast('JSON inválido.'); } });
    $('#pushRemote').addEventListener('click', () => pushRemote(true));
    $('#pullRemote').addEventListener('click', () => pullRemote(true));
  }

  function adminSenha(box) {
    box.innerHTML = `<div class="section-title"><div><h2>Alterar senha</h2><p>Senha local do administrador neste app.</p></div></div><input class="input" id="newPass" type="password" placeholder="Nova senha"><br><br><button class="primary" id="savePass">Salvar senha</button>`;
    $('#savePass').addEventListener('click', () => { const p=$('#newPass').value; if(p.length<4) return toast('Use pelo menos 4 caracteres.'); localStorage.setItem('glvma-admin-pass', p); toast('Senha alterada.'); });
  }

  function downloadFile(name, content, type='text/plain') {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type }));
    a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async function enableNotifications() {
    if (!('Notification' in window)) return toast('Este navegador não suporta notificações.');
    const perm = await Notification.requestPermission();
    if (perm === 'granted') { localStorage.setItem(STORAGE_NOTIF, 'true'); toast('Notificações ativadas.'); scheduleNotifications(); }
    else toast('Permissão de notificação não autorizada.');
  }

  function showNotification(title, body) {
    if ('Notification' in window && Notification.permission === 'granted') new Notification(title, { body, icon: 'icon-192.png' });
    openModal(`<div class="modal-card"><div class="section-title"><div><h2>${html(title)}</h2><p>Notificação</p></div><button class="icon-btn close-modal">×</button></div><p>${richText(body)}</p>${linkPreviews(body, title || 'Notificação')}</div>`);
  }

  function scheduleNotifications() {
    if (localStorage.getItem(STORAGE_NOTIF) !== 'true') return;
    const now = Date.now();
    getCollection('notificacoes').filter(n => n.ativo !== false && n.data && n.hora).forEach(n => {
      const key = `glvma-notified-${n.id}`;
      const t = new Date(`${n.data}T${n.hora}:00`).getTime();
      if (Number.isNaN(t) || localStorage.getItem(key)) return;
      if (t <= now) { localStorage.setItem(key,'1'); showNotification(n.titulo, n.mensagem || 'Você tem uma notificação do grupo de louvor.'); }
      else if (t - now < 1000 * 60 * 60 * 24) setTimeout(() => { localStorage.setItem(key,'1'); showNotification(n.titulo, n.mensagem || 'Você tem uma notificação do grupo de louvor.'); }, t - now);
    });
  }

  function showBirthdayPopupOnce() {
    const people = todayBirthdays();
    if (!people.length) return;
    const key = `glvma-bday-${byDate()}`;
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, '1');
    showNotification('Aniversariante do dia 🎂', people.map(p => p.nomeCompleto).join(', '));
  }

  async function pushRemote(manual=false) {
    if (!window.GL_VMA_SYNC_CONFIG?.enabled) { if(manual) toast('Firebase não configurado.'); return; }
    try {
      const { initializeApp } = await import('https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js');
      const { getFirestore, doc, setDoc } = await import('https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js');
      const cfg = window.GL_VMA_SYNC_CONFIG;
      const app = initializeApp(cfg.firebaseConfig);
      const db = getFirestore(app);
      await setDoc(doc(db, cfg.collection, cfg.document), { payload: state.db, updatedAt: new Date().toISOString() });
      toast('Dados enviados para nuvem.');
    } catch (e) { console.warn(e); if(manual) toast('Falha ao enviar para nuvem.'); }
  }

  async function pullRemote(manual=false) {
    if (!window.GL_VMA_SYNC_CONFIG?.enabled) { if(manual) toast('Firebase não configurado.'); return; }
    try {
      const { initializeApp } = await import('https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js');
      const { getFirestore, doc, getDoc } = await import('https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js');
      const cfg = window.GL_VMA_SYNC_CONFIG;
      const app = initializeApp(cfg.firebaseConfig);
      const db = getFirestore(app);
      const snap = await getDoc(doc(db, cfg.collection, cfg.document));
      if (snap.exists() && snap.data().payload) { state.db = snap.data().payload; saveDb({ silent:true }); render(); toast('Dados atualizados da nuvem.'); }
      else if (manual) toast('Nenhum dado encontrado na nuvem.');
    } catch (e) { console.warn(e); if(manual) toast('Falha ao baixar da nuvem.'); }
  }

  function groupBy(arr, fn) { return arr.reduce((acc, item) => { const k = fn(item); (acc[k] ||= []).push(item); return acc; }, {}); }
  function debounce(fn, ms) { let t; return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); }; }

  const autoCloudSave = debounce(() => { if (navigator.onLine) saveDb({ silent:true, sync:true }); else saveDb({ silent:true }); }, 1200);
  const autoCloudPull = debounce(() => { if (navigator.onLine && state.page !== 'admin') pullRemote(false); }, 800);

  function startAutoUpdates() {
    window.addEventListener('online', autoCloudPull);
    setInterval(() => { if (navigator.onLine && state.page !== 'admin') pullRemote(false); }, 3 * 60 * 1000);
  }

  function bindGlobalEvents() {
    $$('.nav-btn').forEach(btn => btn.addEventListener('click', () => {
      if (btn.dataset.nav === 'more') navigate('more');
      else navigate(btn.dataset.nav);
    }));
    $('#btnBack')?.addEventListener('click', () => { if ($('#songView')) closeSong(); else navigate(state.lastPage || 'home'); });
    $('#topAdminBtn')?.addEventListener('click', () => navigate('admin'));
    $('#refreshBtn')?.addEventListener('click', async () => {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map(r => r.update()));
      }
      await pullRemote(false);
      toast('Verificando atualizações...');
      setTimeout(() => location.reload(), 700);
    });
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); state.deferredPrompt = e; if (!state.isStandalone) $('#installBtn').hidden = false; });
    $('#installBtn')?.addEventListener('click', async () => { if (!state.deferredPrompt) return; state.deferredPrompt.prompt(); await state.deferredPrompt.userChoice; $('#installBtn').hidden = true; state.deferredPrompt = null; });
    window.addEventListener('appinstalled', () => { state.isStandalone = true; $('#installBtn').hidden = true; });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if ($('#songView')) closeSong(); else closeModal(); } });
  }

  async function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    try {
      const reg = await navigator.serviceWorker.register('service-worker.js');
      reg.addEventListener('updatefound', () => {
        const worker = reg.installing;
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) toast('Atualização baixada. Reabra o app.');
        });
      });
      navigator.serviceWorker.addEventListener('controllerchange', () => console.log('Novo service worker ativo'));
    } catch (e) { console.warn('Service worker não registrado', e); }
  }

  async function init() {
    state.db = loadDb();
    bindGlobalEvents();
    await registerServiceWorker();
    render();
    scheduleNotifications();
    pullRemote(false);
    startAutoUpdates();
  }

  init();
})();
