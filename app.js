(function(){'use strict';
 const REPO='dp2comunicacoes-hub/grupo-louvor-vma';
 const BRANCH='ad-vma-igreja';
 const RAW='./api/site';
 const LS='advma_content_backup_v1';
 const $=id=>document.getElementById(id);
 const WEEK=['Domingo','Segunda-feira','Terça-feira','Quarta-feira','Quinta-feira','Sexta-feira','Sábado'];
 const MONTH=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
 let state=null, toastTimer=null, installPrompt=null, lastFetch=0;
 const escapeHtml=s=>String(s==null?'':s).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
 const validConfig=x=>!!(x&&x.church&&typeof x.church.pixKey==='string'&&Array.isArray(x.services)&&Array.isArray(x.notices)&&Array.isArray(x.events));
 const $set=(id,text)=>{const el=$(id);if(el)el.textContent=String(text||'');};
 function toast(message){const el=$('toast');el.textContent=message;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),3200);}
 function nowBrazil(){
  try{const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date());const m={};parts.forEach(p=>m[p.type]=p.value);return {y:+m.year,mo:+m.month,d:+m.day,h:+m.hour,mi:+m.minute};}catch(e){const d=new Date();return {y:d.getFullYear(),mo:d.getMonth()+1,d:d.getDate(),h:d.getHours(),mi:d.getMinutes()};}
 }
 function nextOccurrence(service){
  const n=nowBrazil(),today=new Date(Date.UTC(n.y,n.mo-1,n.d));
  const day=today.getUTCDay(),hr=(service.time||'19:30').split(':').map(Number);
  let extra=((Number(service.weekday)-day)+7)%7;
  if(extra===0&&(hr[0]*60+hr[1])<=n.h*60+n.mi)extra=7;
  const cancelled=String(service.skipDate||'');
  let next=new Date(Date.UTC(n.y,n.mo-1,n.d+extra,hr[0],hr[1]));
  const localDay=[next.getUTCFullYear(),pad(next.getUTCMonth()+1),pad(next.getUTCDate())].join('-');
  if(cancelled&&cancelled===localDay)next=new Date(next.getTime()+7*86400000);
  return {service,utc:next.getTime(),dt:next};
 }
 function pad(n){return String(n).padStart(2,'0');}
 function formatTime(t){return (t||'').replace(':','h')+'min';}
 function prettyTime(t){const [hh,mm]=String(t||'00:00').split(':');return mm==='00'?Number(hh)+'h':Number(hh)+'h'+mm;}
 function shortDate(str){if(!str)return '';const d=String(str).slice(0,10).split('-');return d.length===3?d[2]+'/'+d[1]+'/'+d[0]:str;}
 function showNext(){
  const el=$('nextService');if(!el||!state)return;
  const r=state.services.map(nextOccurrence).sort((a,b)=>a.utc-b.utc)[0];
  if(!r){el.innerHTML='<div class="empty-card">Programação ainda não cadastrada.</div>';return;}
  const d=r.dt,s=r.service;const label=WEEK[d.getUTCDay()];const day=d.getUTCDate(),month=MONTH[d.getUTCMonth()];
  el.innerHTML='<div class="next-main"><div class="next-date"><span class="day">'+day+'</span><span class="month">'+month.slice(0,3).toUpperCase()+'</span></div><div class="next-meta"><span class="next-weekday">'+escapeHtml(label)+'</span><strong>'+escapeHtml(s.title)+'</strong><p>◷ &nbsp;'+escapeHtml(prettyTime(s.time))+' &nbsp;·&nbsp; Vila Maria Augusta</p></div></div><div class="next-bottom"><span>Você é nosso convidado!</span><button class="small-button" type="button" data-cal="'+escapeHtml(s.id)+'">+ Lembrar na agenda</button></div>';
 }
 function renderServices(){
  const el=$('services');if(!el||!state)return;
  const list=state.services.slice().sort((a,b)=>{if(a.weekday!==b.weekday)return ((a.weekday+6)%7)-((b.weekday+6)%7);return a.time.localeCompare(b.time);});
  el.innerHTML=list.map(s=>'<article class="service-card"><div class="service-day"><span>'+escapeHtml(WEEK[s.weekday].slice(0,3).toUpperCase())+'</span><span>'+escapeHtml(prettyTime(s.time))+'</span></div><div class="service-info"><strong>'+escapeHtml(s.title)+'</strong><small>'+escapeHtml(WEEK[s.weekday])+' · '+escapeHtml(prettyTime(s.time))+'</small>'+(s.skipDate?'<small class=service-exception>Sem culto em '+escapeHtml(shortDate(s.skipDate))+'</small>':'')+'</div><button type="button" class="calendar-button" data-cal="'+escapeHtml(s.id)+'" aria-label="Adicionar '+escapeHtml(s.title)+' ao calendário">+ Agenda</button></article>').join('');
 }
 function renderNotices(){
  if(!state)return;const el=$('notices'),notices=state.notices.filter(x=>x.active!==false).slice().sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
  $set('noticeCount',notices.length+(notices.length===1?' aviso':' avisos'));
  if(!notices.length){el.innerHTML='<div class="empty-card"><span class="empty-icon">▣</span>Nenhum comunicado publicado no momento.<br>Volte aqui para acompanhar as novidades.</div>';return;}
  el.innerHTML=notices.map(n=>'<article class="notice-card"><div class="notice-meta"><span class="notice-kind">'+escapeHtml(n.category||'Comunicado')+'</span><span class="notice-date">'+escapeHtml(shortDate(n.date))+'</span></div><h3>'+escapeHtml(n.title||'Aviso')+'</h3><p>'+escapeHtml(n.body||'')+'</p></article>').join('');
 }
 function renderEvents(){
  if(!state)return;const el=$('events'),n=nowBrazil(),today=[n.y,pad(n.mo),pad(n.d)].join('-');
  const events=state.events.filter(e=>e.active!==false&&String(e.date||'')>=today).slice().sort((a,b)=>String(a.date).localeCompare(String(b.date)));
  if(!events.length){el.innerHTML='<div class="empty-card"><span class="empty-icon">▦</span>Os próximos eventos especiais serão anunciados aqui.</div>';return;}
  el.innerHTML=events.map(e=>'<article class="event-card"><div class="event-date">'+escapeHtml(shortDate(e.date))+(e.time?' · '+escapeHtml(prettyTime(e.time)):'')+'</div><h3>'+escapeHtml(e.title||'Evento')+'</h3><p>'+escapeHtml(e.body||'')+'</p></article>').join('');
 }
 function maskPix(k){const digits=String(k||'').replace(/\D/g,'');return digits.length===14?digits.slice(0,2)+'.'+digits.slice(2,5)+'.'+digits.slice(5,8)+'/'+digits.slice(8,12)+'-'+digits.slice(12):k;}
 const tlv=(id,v)=>id+pad(v.length)+v;
 function pixCode(ch){
  if(!ch.pixVerified||!ch.pixMerchantName||!ch.pixMerchantCity||!ch.pixKey)return null;
  const ascii=str=>String(str||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9 .-]/g,'').trim();
  const name=ascii(ch.pixMerchantName).slice(0,25),city=ascii(ch.pixMerchantCity).slice(0,15),key=String(ch.pixKey).replace(/\s+/g,'');
  if(!name||!city||!key)return null;
  const payload=tlv('00','01')+tlv('26',tlv('00','br.gov.bcb.pix')+tlv('01',key))+tlv('52','0000')+tlv('53','986')+tlv('58','BR')+tlv('59',name)+tlv('60',city)+tlv('62',tlv('05','***'))+'6304';
  let crc=0xffff;for(let i=0;i<payload.length;i++){crc^=payload.charCodeAt(i)<<8;for(let b=0;b<8;b++)crc=crc&0x8000?((crc<<1)^0x1021)&0xffff:(crc<<1)&0xffff;}
  return payload+crc.toString(16).padStart(4,'0').toUpperCase();
 }
 function renderChurch(){
  const ch=state.church;
  $set('welcome',ch.welcome);$set('pixMasked',maskPix(ch.pixKey));$set('pixBank',ch.pixBank||'Banco do Brasil');$set('pixRecipientName',ch.pixDisplayName||ch.ministry||'Igreja Evangélica Assembléia de Deus em São Miguel Paulista');$set('addressText',ch.address);
  $('mapLink').href='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(ch.address||'Rua Tiradentes, 272, Itaquaquecetuba, SP, Brasil');
  const full=pixCode(ch);$('copyFullPix').classList.toggle('hidden',!full);
  const update=new Date(state.updatedAt||Date.now());$set('lastUpdate','Informações atualizadas em '+(isNaN(update)?'—':update.toLocaleDateString('pt-BR')));
 }
 function renderAll(){if(!state)return;showNext();renderServices();renderNotices();renderEvents();renderChurch();}
 function storeData(payload){try{localStorage.setItem(LS,JSON.stringify(payload));}catch(e){}}
 function loadStored(){try{const data=JSON.parse(localStorage.getItem(LS)||'null');if(validConfig(data)){state=data;renderAll();}}catch(e){}}
 async function loadLive(force){if(!force&&Date.now()-lastFetch<60000)return;lastFetch=Date.now();
  const links=[RAW+'?v='+Math.floor(Date.now()/60000),'./data/site.json?t='+Math.floor(Date.now()/60000)];
  let updated=false;for(const url of links){try{const res=await fetch(url,{cache:'no-store'});if(!res.ok)throw new Error('HTTP '+res.status);const data=await res.json();if(!validConfig(data))throw new Error('Dados inválidos');const old=state&&state.updatedAt||'';state=data;storeData(data);renderAll();updated=true;if(old&&old!==data.updatedAt)toast('Informações da igreja atualizadas.');break;}catch(e){console.info('Fonte temporariamente indisponível:',url.split('?')[0]);}}
  $('connection').classList.toggle('offline',!updated);
  $('connection').innerHTML=updated?'<span class="status-dot"></span> Conectado':'<span class="status-dot"></span> Offline';
 }
 function copyText(value){
  if(navigator.clipboard&&window.isSecureContext)return navigator.clipboard.writeText(value);
  return new Promise((resolve,reject)=>{const el=document.createElement('textarea');el.value=value;el.setAttribute('readonly','');el.style.position='fixed';el.style.opacity='0';document.body.appendChild(el);el.select();let ok=false;try{ok=document.execCommand('copy');}catch(e){}document.body.removeChild(el);ok?resolve():reject(new Error('Copiar indisponível'));});
 }
 function icsEscape(s){return String(s||'').replace(/\\/g,'\\\\').replace(/\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;');}
 function datetimeIcs(d){return [d.getUTCFullYear(),pad(d.getUTCMonth()+1),pad(d.getUTCDate())].join('')+'T'+pad(d.getUTCHours())+pad(d.getUTCMinutes())+'00';}
 function downloadCalendar(id){
  const s=state&&state.services.find(x=>x.id===id);if(!s){toast('Culto indisponível.');return;}
  const o=nextOccurrence(s),d=o.dt,ending=new Date(d.getTime()+Math.max(30,Number(s.duration)||90)*60000);
  const w=['SU','MO','TU','WE','TH','FR','SA'][s.weekday];
  const ics=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//AD Vila Maria Augusta//Cultos//PT-BR','CALSCALE:GREGORIAN','METHOD:PUBLISH','BEGIN:VTIMEZONE','TZID:America/Sao_Paulo','BEGIN:STANDARD','DTSTART:19700101T000000','TZOFFSETFROM:-0300','TZOFFSETTO:-0300','TZNAME:BRT','END:STANDARD','END:VTIMEZONE','BEGIN:VEVENT','UID:'+s.id+'@advilamariaaugusta.local','DTSTAMP:'+datetimeIcs(new Date())+'Z','DTSTART;TZID=America/Sao_Paulo:'+datetimeIcs(d),'DTEND;TZID=America/Sao_Paulo:'+datetimeIcs(ending),'RRULE:FREQ=WEEKLY;BYDAY='+w,'SUMMARY:'+icsEscape(s.title+' — AD Vila Maria Augusta'),'LOCATION:'+icsEscape(state.church.address),'DESCRIPTION:'+icsEscape('Culto semanal da Assembleia de Deus — Vila Maria Augusta'),'BEGIN:VALARM','TRIGGER:-PT60M','ACTION:DISPLAY','DESCRIPTION:Lembrete de culto — AD Vila Maria Augusta','END:VALARM','END:VEVENT','END:VCALENDAR'].join('\r\n')+'\r\n';
  const blob=new Blob([ics],{type:'text/calendar;charset=utf-8'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='culto-'+s.id+'.ics';document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),6000);
  toast('Agenda preparada com lembrete 1 hora antes. Importe no calendário do celular.');
 }
 function setNav(id){document.querySelectorAll('.nav-item').forEach(a=>a.classList.toggle('current',a.dataset.nav===id));}
 function init(){
  document.addEventListener('click',ev=>{const btn=ev.target.closest('[data-cal]');if(btn){downloadCalendar(btn.dataset.cal);return;}const a=ev.target.closest('[data-nav]');if(a)setNav(a.dataset.nav);});
  $('copyPix').addEventListener('click',()=>copyText(state.church.pixKey).then(()=>toast('Chave Pix copiada. Confira o beneficiário no banco.')).catch(()=>toast('Não foi possível copiar. Selecione a chave manualmente.')));
  $('copyFullPix').addEventListener('click',()=>{const v=pixCode(state.church);if(v)copyText(v).then(()=>toast('Código Pix Copia e Cola copiado. Confirme os dados no banco.')).catch(()=>toast('Não foi possível copiar automaticamente.'));});
  $('closeDialog').addEventListener('click',()=>$('installDialog').close());
  $('installBtn').addEventListener('click',()=>{if(installPrompt){installPrompt.prompt();installPrompt.userChoice.finally(()=>installPrompt=null);}else $('installDialog').showModal();});
  window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;});
  window.addEventListener('appinstalled',()=>{toast('Aplicativo adicionado à tela inicial.');$('installBanner').classList.add('hidden');});
  if(window.matchMedia('(display-mode:standalone)').matches||window.navigator.standalone)$('installBanner').classList.add('hidden');
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)loadLive(false);});
  window.addEventListener('online',()=>loadLive(true));
  loadStored();loadLive(true);setInterval(()=>{if(!document.hidden)loadLive(false);},120000);
  if('serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./service-worker.js').catch(()=>{}));
 }
 init();
})();
