(function(){'use strict';
 const REPO='dp2comunicacoes-hub/grupo-louvor-vma';
 const BRANCH='ad-vma-igreja';
 const RAW='./api/site';
 const LS='advma_content_backup_v1';
 const $=id=>document.getElementById(id);
 const WEEK=['Domingo','Segunda-feira','Terça-feira','Quarta-feira','Quinta-feira','Sexta-feira','Sábado'];
 const MONTH=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
 let state=null, toastTimer=null, installPrompt=null, lastFetch=0, soundActivated=false;
 let agendaArea='vma',agendaMonth='semana',noticeMonth='todos';
 const escapeHtml=s=>String(s==null?'':s).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
 const validConfig=x=>!!(x&&x.church&&typeof x.church.pixKey==='string'&&Array.isArray(x.services)&&Array.isArray(x.notices)&&Array.isArray(x.events));
 const $set=(id,text)=>{const el=$(id);if(el)el.textContent=String(text||'');};
 function toast(message){const el=$('toast');el.textContent=message;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),3200);}
 function nowBrazil(){
  try{const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date());const m={};parts.forEach(p=>m[p.type]=p.value);return {y:+m.year,mo:+m.month,d:+m.day,h:+m.hour,mi:+m.minute};}catch(e){const d=new Date();return {y:d.getFullYear(),mo:d.getMonth()+1,d:d.getDate(),h:d.getHours(),mi:d.getMinutes()};}
 }
 function localDate(y,m,d){return y+'-'+pad(m)+'-'+pad(d);}
 function brazilToday(){const n=nowBrazil();return localDate(n.y,n.mo,n.d);}
 function monthLabel(ym){const [y,m]=ym.split('-').map(Number);return MONTH[m-1].charAt(0).toUpperCase()+MONTH[m-1].slice(1)+' de '+y;}
 function currentWeekRange(){
  const n=nowBrazil(),today=new Date(Date.UTC(n.y,n.mo-1,n.d));
  const monday=new Date(Date.UTC(n.y,n.mo-1,n.d-((today.getUTCDay()+6)%7)));
  const sunday=new Date(Date.UTC(monday.getUTCFullYear(),monday.getUTCMonth(),monday.getUTCDate()+6));
  const iso=x=>localDate(x.getUTCFullYear(),x.getUTCMonth()+1,x.getUTCDate());
  return {start:iso(monday),end:iso(sunday)};
 }
 function agendaPeriod(){
  if(agendaMonth==='semana'||!agendaMonth){
   const w=currentWeekRange();
   return {...w,weekly:true,months:[...new Set([w.start.slice(0,7),w.end.slice(0,7)])]};
  }
  const [year,month]=agendaMonth.split('-').map(Number);
  if(!year||month<1||month>12){const w=currentWeekRange();return {...w,weekly:true,months:[...new Set([w.start.slice(0,7),w.end.slice(0,7)])]};}
  const days=new Date(Date.UTC(year,month,0)).getUTCDate();
  return {start:agendaMonth+'-01',end:agendaMonth+'-'+pad(days),weekly:false,months:[agendaMonth]};
 }
 function occurrenceLocal(s,day){
  const ym=day.slice(0,7),dt=new Date(day+'T12:00:00Z'),secondSunday=dt.getUTCDay()===0&&dt.getUTCDate()>7&&dt.getUTCDate()<=14;
  if(s.skipDate===day)return null;
  if(s.id==='dom-familia'&&secondSunday)return null;
  if(s.id==='dom-ceia'&&!secondSunday)return null;
  return {id:s.id,date:day,time:s.time,duration:s.duration||90,title:s.title,body:s.description||'',area:'vma',kind:'culto',label:'Vila Maria Augusta'};
 }
 function allServices(){
  if(!state)return [];
  const list=state.services.slice();
  const family=list.find(x=>x.id==='dom-familia');
  if(family)list.push({...family,id:'dom-ceia',title:'Culto de Santa Ceia',description:'Segundo domingo de cada mês às 18h30'});
  return list;
 }
 function occurInMonth(service,ym){
  const [y,m]=ym.split('-').map(Number),days=new Date(Date.UTC(y,m,0)).getUTCDate();
  const results=[];
  for(let day=1;day<=days;day++){
   const ds=localDate(y,m,day),d=new Date(Date.UTC(y,m-1,day));
   if(d.getUTCDay()===Number(service.weekday)){
    const r=occurrenceLocal(service,ds);if(r)results.push(r);
   }
  }
  return results;
 }
 function nextOccurrence(service){
  const n=nowBrazil(),ym=localDate(n.y,n.mo,n.d).slice(0,7);
  for(let delta=0;delta<=45;delta++){
   const date=new Date(Date.UTC(n.y,n.mo-1,n.d+delta));
   if(date.getUTCDay()!==Number(service.weekday))continue;
   const ds=localDate(date.getUTCFullYear(),date.getUTCMonth()+1,date.getUTCDate());
   const o=occurrenceLocal(service,ds);if(!o)continue;
   const [h,mi]=(service.time||'19:30').split(':').map(Number);
   if(delta===0&&(h*60+mi)<=n.h*60+n.mi)continue;
   const dt=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate(),h,mi));
   return {service,utc:dt.getTime(),dt,occurrence:o};
  }
  return null;
 }
 function allUpcomingServices(){return allServices().map(nextOccurrence).filter(Boolean).sort((a,b)=>a.utc-b.utc);}
 function makeMonthOptions(selected,showAll){
  // Apenas dezembro de 2026 e os doze meses de 2027, conforme solicitado.
  const opts=['2026-12'];
  for(let month=1;month<=12;month++)opts.push(localDate(2027,month,1).slice(0,7));
  const top=showAll?'<option value="todos">Todos os meses</option>':'';
  return top+opts.map(x=>'<option value="'+x+'"'+(selected===x?' selected':'')+'>'+escapeHtml(monthLabel(x))+'</option>').join('');
 }
 function googleCalendarLink(item){
  const startDate=String(item.date||'').slice(0,10),endDate=String(item.endDate||item.date||'').slice(0,10);
  const [y,m,d]=startDate.split('-').map(Number);
  const q=new URLSearchParams({action:'TEMPLATE',text:item.title+' — AD '+(item.area==='sede'?'São Miguel Paulista - Sede':'Vila Maria Augusta'),details:(item.body||'')+'\nAgenda informativa da igreja. Confirme o lembrete nas configurações do Google Agenda.',location:item.area==='sede'?'Assembleia de Deus em São Miguel Paulista — Sede':state.church.address||''});
  if(item.time){
   const [hh,mm]=item.time.split(':').map(Number),start=new Date(Date.UTC(y,m-1,d,hh+3,mm));
   const end=new Date(start.getTime()+Math.max(30,Number(item.duration)||90)*60000);
   const g=x=>x.toISOString().replace(/[-:]/g,'').slice(0,15)+'Z';
   q.set('dates',g(start)+'/'+g(end));q.set('ctz','America/Sao_Paulo');
  }else{
   const last=new Date(endDate+'T00:00:00Z');last.setUTCDate(last.getUTCDate()+1);
   const ymd=t=>t.toISOString().slice(0,10).replace(/-/g,'');
   q.set('dates',ymd(new Date(startDate+'T00:00:00Z'))+'/'+ymd(last));
  }
  if(item.recurrence)q.set('recur',item.recurrence);
  return 'https://calendar.google.com/calendar/render?'+q.toString();
 }
 function androidCalendarIntent(item){
  const parts=String(item.date||'').slice(0,10).split('-').map(Number);
  const [year,month,day]=parts;
  const hasTime=!!item.time;
  const [hour,minute]=hasTime?item.time.split(':').map(Number):[0,0];
  const start=Date.UTC(year,month-1,day,hour+(hasTime?3:0),minute);
  let end;
  if(hasTime){
   end=start+Math.max(30,Number(item.duration)||90)*60000;
  }else{
   const last=String(item.endDate||item.date||'').slice(0,10).split('-').map(Number);
   end=Date.UTC(last[0],last[1]-1,last[2]+1);
  }
  const encode=x=>encodeURIComponent(String(x||''));
  const area=item.area==='sede'?'São Miguel Paulista - Sede':'Vila Maria Augusta';
  const title=item.title+' — AD '+area;
  const location=item.area==='sede'?'Assembleia de Deus em São Miguel Paulista — Sede':state.church.address||'';
  const fields=[
   'scheme=content','action=android.intent.action.INSERT','type=vnd.android.cursor.dir/event',
   'package=com.google.android.calendar',
   'S.title='+encode(title),'S.description='+encode((item.body||'')+'\\nAgenda informativa da igreja.'),
   'S.eventLocation='+encode(location),
   'l.beginTime='+start,'l.endTime='+end,'B.allDay='+(!hasTime)
  ];
  if(item.recurrence)fields.push('S.rrule='+encode(item.recurrence.replace(/^RRULE:/,'')));
  fields.push('S.browser_fallback_url='+encode(googleCalendarLink(item)));
  return 'intent://com.android.calendar/events#Intent;'+fields.join(';')+';end';
 }
 function openCalendar(item){
  if(!item||!item.date)return;
  // Android: solicitar diretamente ao Google Agenda instalado que crie o evento.
  // Se o navegador impedir a integração nativa, usar o editor web como alternativa.
  if(/Android/i.test(navigator.userAgent)){
   window.location.href=androidCalendarIntent(item);
   return;
  }
  const mobile=(navigator.userAgentData&&navigator.userAgentData.mobile)||/iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const link=document.createElement('a');link.href=googleCalendarLink(item);link.target=mobile?'_self':'_blank';link.rel='noopener noreferrer';document.body.appendChild(link);link.click();link.remove();
  if(!mobile)toast('Google Agenda aberto. Confira e toque em Salvar; ative os alertas no Google Agenda.');
 }
 function todayItems(){
  if(!state)return [];
  const today=brazilToday(),day=new Date(today+'T12:00:00Z').getUTCDay(),items=[];
  for(const s of allServices()){
   if(Number(s.weekday)!==day)continue;
   const o=occurrenceLocal(s,today);
   if(o)items.push({...o,area:'vma',kind:'culto'});
  }
  for(const e of state.events||[]){
   if(e.active===false||!e.date||e.date>today||String(e.endDate||e.date)<today)continue;
   items.push({...e,area:e.area==='sede'?'sede':'vma',kind:'evento'});
  }
  for(const b of state.birthdays||[]){
   if(b.active===false||+b.month!==Number(today.slice(5,7))||+b.day!==Number(today.slice(8,10)))continue;
   items.push({title:'Aniversário de '+b.name,kind:'aniversario',area:'aniversarios',date:today,time:''});
  }
  for(const n of state.notices||[]){
   if(n.active===false||n.date!==today)continue;
   items.push({title:'Aviso: '+n.title,kind:'aviso',area:'vma',date:today,time:'',body:n.body||''});
  }
  return items.sort((a,b)=>(a.time||'99:99').localeCompare(b.time||'99:99'));
 }
 function renderToday(){
  const box=$('todayPanel');if(!box||!state)return;
  const items=todayItems();
  if(!items.length){box.classList.add('hidden');box.innerHTML='';return;}
  const today=brazilToday();
  const dow=WEEK[new Date(today+'T12:00:00Z').getUTCDay()];
  const label=x=>x.area==='sede'?'Sede':x.area==='aniversarios'?'Aniversariante':'Vila Maria Augusta';
  box.classList.remove('hidden');
  box.innerHTML='<div class="today-heading"><span class="today-eyebrow">🔔 HOJE, '+escapeHtml(dow.toUpperCase())+' · '+escapeHtml(shortDate(today))+'</span><h2>Programação de hoje</h2><p>Confira os horários e compromissos da igreja.</p></div><div class="today-items">'+items.map(x=>'<div class="today-item"><span class="today-time">'+(x.time?escapeHtml(prettyTime(x.time)):'Hoje')+'</span><span class="today-info"><strong>'+escapeHtml(x.title||'Compromisso')+'</strong><small>'+escapeHtml(label(x))+'</small></span></div>').join('')+'</div>';
 }
 function noticeTodaySummary(){return todayItems().map(x=>(x.time?x.title+' às '+prettyTime(x.time):x.title));}
 function playReminderTone(){
  try{
   const Audio=window.AudioContext||window.webkitAudioContext;
   if(!Audio)return;
   const ctx=new Audio(),start=ctx.currentTime;
   for(let i=0;i<2;i++){
    const osc=ctx.createOscillator(),gain=ctx.createGain(),t=start+i*.23;
    osc.type='sine';osc.frequency.value=i?880:660;
    gain.gain.setValueAtTime(.0001,t);
    gain.gain.exponentialRampToValueAtTime(.11,t+.025);
    gain.gain.exponentialRampToValueAtTime(.0001,t+.18);
    osc.connect(gain);gain.connect(ctx.destination);
    osc.start(t);osc.stop(t+.2);
   }
   setTimeout(()=>ctx.close().catch(()=>{}),900);
  }catch(e){}
 }
 function maybeChimeToday(){
  if(!soundActivated||document.hidden||!state||localStorage.getItem('ad_vma_foreground_alert')!=='1'||!todayItems().length)return;
  const key='ad_vma_tone_'+brazilToday();
  if(localStorage.getItem(key)==='1')return;
  localStorage.setItem(key,'1');
  playReminderTone();
 }
 function refreshAlertStatus(extra){
  const btn=$('enableAlerts'),msg=$('alertStatus');if(!btn||!msg)return;
  const active=localStorage.getItem('ad_vma_foreground_alert')==='1';
  btn.textContent=active?'Desativar lembretes neste aparelho':'Ativar lembretes neste aparelho';
  let system='';
  if(!('Notification' in window)||!window.isSecureContext)system=' Notificações do sistema indisponíveis neste navegador.';
  else if(Notification.permission==='granted')system=' Notificações do navegador: permitidas.';
  else if(Notification.permission==='denied')system=' Notificações do navegador bloqueadas: abra as permissões deste site no Chrome/Brave ou nas configurações do Android para permitir.';
  else system=' Notificações do navegador: ainda não autorizadas. A solicitação pode ser ignorada sem perder os avisos na tela.';
  msg.textContent=(active?'Lembretes nesta tela ativados. A programação do dia aparece ao abrir o aplicativo; o som funciona com o site aberto após interação.':'Ative os lembretes para ter som quando houver programação no dia, enquanto o aplicativo estiver aberto. A programação do dia aparece na tela mesmo sem permissão.')+system+(extra?' '+extra:'')+' Avisos com o aplicativo fechado exigem notificações push, que ainda não estão configuradas.';
 }
 async function requestAppAlerts(){
  const enabled=localStorage.getItem('ad_vma_foreground_alert')==='1';
  if(enabled){localStorage.removeItem('ad_vma_foreground_alert');refreshAlertStatus();toast('Som dos lembretes desativado neste aparelho. A agenda do dia continua visível.');return;}
  localStorage.setItem('ad_vma_foreground_alert','1');
  soundActivated=true;
  refreshAlertStatus();
  maybeChimeToday();
  if(!('Notification' in window)||!window.isSecureContext)return;
  try{
   const permission=Notification.permission==='default'?await Notification.requestPermission():Notification.permission;
   refreshAlertStatus(permission==='default'?'O navegador não exibiu ou não confirmou a autorização.':'');
   if(permission==='granted')showTodaysAlerts(true);
  }catch(e){refreshAlertStatus('Não foi possível solicitar a permissão do navegador. Os avisos na tela continuam ativos.');}
 }
 async function showTodaysAlerts(force){
  if(document.hidden||!state||!('Notification' in window)||Notification.permission!=='granted'||localStorage.getItem('ad_vma_foreground_alert')!=='1')return;
  const today=brazilToday(),key='ad_vma_foreground_sent_'+today;
  if(localStorage.getItem(key)==='1')return;
  const items=noticeTodaySummary();if(!items.length)return;
  const options={body:items.slice(0,4).join(' • '),icon:'./assets/icon-192.png',tag:'vma-'+today};
  try{
   if('serviceWorker' in navigator){
    const reg=await navigator.serviceWorker.register('./service-worker.js');
    if(typeof reg.showNotification!=='function')return;
    await reg.showNotification('AD Vila Maria Augusta — Hoje',options);
   }else if(!/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)){
    new Notification('AD Vila Maria Augusta — Hoje',options);
   }else return;
   localStorage.setItem(key,'1');
  }catch(e){
   refreshAlertStatus('O navegador não conseguiu mostrar o aviso do sistema; consulte a programação do dia na tela.');
  }
 }
 function pad(n){return String(n).padStart(2,'0');}
 function formatTime(t){return (t||'').replace(':','h')+'min';}
 function prettyTime(t){const [hh,mm]=String(t||'00:00').split(':');return mm==='00'?Number(hh)+'h':Number(hh)+'h'+mm;}
 function shortDate(str){if(!str)return '';const d=String(str).slice(0,10).split('-');return d.length===3?d[2]+'/'+d[1]+'/'+d[0]:str;}
 function showNext(){
  const el=$('nextService');if(!el||!state)return;
  const r=allUpcomingServices()[0];
  if(!r){el.innerHTML='<div class="empty-card">Programação ainda não cadastrada.</div>';return;}
  const d=r.dt,s=r.service;const label=WEEK[d.getUTCDay()];const day=d.getUTCDate(),month=MONTH[d.getUTCMonth()];
  el.innerHTML='<div class="next-main"><div class="next-date"><span class="day">'+day+'</span><span class="month">'+month.slice(0,3).toUpperCase()+'</span></div><div class="next-meta"><span class="next-weekday">'+escapeHtml(label)+'</span><strong>'+escapeHtml(s.title)+'</strong><p>◷ &nbsp;'+escapeHtml(prettyTime(s.time))+' &nbsp;·&nbsp; Vila Maria Augusta</p></div></div><div class="next-bottom"><span>Você é nosso convidado!</span><button class="small-button" type="button" data-cal="'+escapeHtml(s.id)+'">+ Google Agenda</button></div>';
 }
 function weekEventsVMA(){
  if(!state)return [];
  const w=currentWeekRange(),months=[...new Set([w.start.slice(0,7),w.end.slice(0,7)])],all=[];
  for(const service of allServices()){
   for(const month of months)all.push(...occurInMonth(service,month));
  }
  for(const event of state.events||[]){
   if(event.active===false||event.area==='sede'||!event.date)continue;
   if(event.date<=w.end&&String(event.endDate||event.date)>=w.start)all.push({...event,kind:'evento',area:'vma'});
  }
  return all.filter(x=>x.date<=w.end&&String(x.endDate||x.date)>=w.start)
   .sort((x,y)=>(x.date+' '+(x.time||'')).localeCompare(y.date+' '+(y.time||'')));
 }
 function renderServices(){
  const el=$('services');if(!el||!state)return;
  const w=currentWeekRange(),all=weekEventsVMA();
  $set('homeWeekCaption','De '+shortDate(w.start)+' a '+shortDate(w.end));
  if(!all.length){el.innerHTML='<div class="empty-card">Não há cultos ou eventos cadastrados para esta semana.</div>';return;}
  el.innerHTML=all.map(ev=>{
   const weekday=WEEK[new Date(ev.date+'T12:00:00Z').getUTCDay()];
   const dateText=weekday+', '+shortDate(ev.date);
   const time=ev.time?prettyTime(ev.time):'Horário a confirmar';
   const description=ev.kind==='evento'?(ev.body||'Programação especial'):(ev.body||'Programação da igreja');
   return '<article class="home-week-card"><div class="home-week-date">'+escapeHtml(dateText)+'</div><h3>'+escapeHtml(ev.title||'Culto')+'</h3><div class="home-week-time">◷ '+escapeHtml(time)+'</div>'+(description?'<p>'+escapeHtml(description)+'</p>':'')+(ev.endDate&&ev.endDate!==ev.date?'<small>Até '+escapeHtml(shortDate(ev.endDate))+'</small>':'')+'<button type="button" class="calendar-button" data-event-cal="'+escapeHtml(ev.id)+'" data-occur-date="'+escapeHtml(ev.date)+'">+ Google Agenda</button></article>';
  }).join('');
 }
 function renderNotices(){
  if(!state)return;
  const w=currentWeekRange(),notices=(state.notices||[]).filter(n=>n.active!==false&&n.date&&n.date>=w.start&&n.date<=w.end).sort((x,y)=>x.date.localeCompare(y.date));
  $set('noticeCount',notices.length+(notices.length===1?' aviso':' avisos'));
  const el=$('notices');if(!el)return;
  if(!notices.length){el.innerHTML='<div class="empty-card">Nenhum aviso cadastrado para esta semana.</div>';return;}
  el.innerHTML=notices.map(n=>'<article class="notice-card"><div class="notice-meta"><span class="notice-kind">'+escapeHtml(n.category||'Aviso')+'</span><span class="notice-date">'+escapeHtml(shortDate(n.date))+'</span></div><h3>'+escapeHtml(n.title||'Aviso')+'</h3><p>'+escapeHtml(n.body||'')+'</p>'+(n.date?'<button type="button" class="calendar-button agenda-calendar" data-notice-cal="'+escapeHtml(n.id)+'">+ Google Agenda</button>':'')+'</article>').join('');
 }
 function birthdayEntries(start,end){
  const list=[],months=[...new Set([start.slice(0,7),end.slice(0,7)])];
  for(const b of state.birthdays||[]){
   if(b.active===false)continue;
   for(const month of months){
    if(Number(b.month)!==Number(month.slice(5,7)))continue;
    const [year,mo]=month.split('-').map(Number),day=Number(b.day);
    if(day<1||day>new Date(Date.UTC(year,mo,0)).getUTCDate())continue;
    const date=month+'-'+pad(day);
    if(date>=start&&date<=end)list.push({name:b.name,date});
   }
  }
  return list.sort((x,y)=>x.date.localeCompare(y.date)||x.name.localeCompare(y.name,'pt-BR'));
 }
 function renderHomeBirthdays(){
  if(!state)return;
  const w=currentWeekRange(),n=nowBrazil(),ym=localDate(n.y,n.mo,1).slice(0,7),last=new Date(Date.UTC(n.y,n.mo,0)).getUTCDate();
  const week=birthdayEntries(w.start,w.end),month=birthdayEntries(ym+'-01',ym+'-'+pad(last));
  $set('birthdayWeekCaption','De '+shortDate(w.start)+' a '+shortDate(w.end));
  $set('birthdayMonthCaption',monthLabel(ym));
  const item=b=>'<div class="birthday-row"><span class="birthday-day">'+escapeHtml(shortDate(b.date).slice(0,5))+'</span><strong>'+escapeHtml(b.name)+'</strong></div>';
  if($('birthdaysWeek'))$('birthdaysWeek').innerHTML=week.length?week.map(item).join(''):'<div class="empty-card">Nenhum aniversariante nesta semana.</div>';
  if($('birthdaysMonth'))$('birthdaysMonth').innerHTML=month.length?month.map(item).join(''):'<div class="empty-card">Nenhum aniversariante neste mês.</div>';
 }
 function renderEvents(){
  if(!state)return;
  const period=agendaPeriod(),sel=$('agendaMonth');
  if(sel){
   const week=currentWeekRange(),range=shortDate(week.start).slice(0,5)+' a '+shortDate(week.end).slice(0,5);
   sel.innerHTML='<option value="semana">Esta semana ('+range+')</option>'+makeMonthOptions(agendaMonth,false);
   sel.value=agendaMonth;
  }
  $set('agendaPeriodCaption',period.weekly?'Programação de '+shortDate(period.start)+' a '+shortDate(period.end):'Programação de '+monthLabel(agendaMonth));
  document.querySelectorAll('[data-area]').forEach(btn=>btn.classList.toggle('selected',btn.dataset.area===agendaArea));
  const all=[];
  if(agendaArea==='vma'){
   for(const s of allServices())for(const month of period.months)all.push(...occurInMonth(s,month));
  }
  for(const ev of state.events||[]){
   if(ev.active===false)continue;
   const area=ev.area==='sede'?'sede':'vma';
   if(agendaArea!==area)continue;
   if(ev.date&&ev.date<=period.end&&String(ev.endDate||ev.date)>=period.start)all.push({...ev,area,kind:'evento'});
  }
  if(agendaArea==='aniversarios'){
   for(const b of state.birthdays||[]){
    if(b.active===false)continue;
    for(const month of period.months){
     if(+b.month!==+month.slice(5,7))continue;
     const [year,mo]=month.split('-').map(Number);
     const day=Number(b.day);
     if(!day||day>new Date(Date.UTC(year,mo,0)).getUTCDate())continue;
     const date=month+'-'+pad(day);
     if(date>=period.start&&date<=period.end)all.push({id:b.id||'aniv-'+b.name,date,title:'Aniversário: '+b.name,area:'aniversarios',kind:'aniversario',body:'Parabéns!',time:'',active:true});
    }
   }
  }
  const el=$('events');
  const filtered=all.filter(e=>e.date<=period.end&&String(e.endDate||e.date)>=period.start);
  filtered.sort((a,b)=>(a.date+' '+(a.time||'')).localeCompare(b.date+' '+(b.time||'')));
  if(!filtered.length){el.innerHTML='<div class="empty-card">Nenhuma programação '+(period.weekly?'nesta semana':'neste mês')+' para '+(agendaArea==='aniversarios'?'aniversariantes':agendaArea==='sede'?'a Sede':'Vila Maria Augusta')+'. Selecione outro período para consultar.</div>';return;}
  el.innerHTML=filtered.map(ev=>'<article class="event-card agenda-card"><div class="event-date">'+escapeHtml(shortDate(ev.date))+(ev.endDate?' até '+escapeHtml(shortDate(ev.endDate)):'')+(ev.time?' · '+escapeHtml(prettyTime(ev.time)):'')+'</div><span class="agenda-area '+escapeHtml(ev.area)+'">'+(ev.area==='sede'?'SEDE':ev.area==='aniversarios'?'ANIVERSÁRIO':'VILA MARIA AUGUSTA')+'</span><h3>'+escapeHtml(ev.title||'Evento')+'</h3>'+(ev.body?'<p>'+escapeHtml(ev.body)+'</p>':'')+'<button type="button" class="calendar-button agenda-calendar" data-event-cal="'+escapeHtml(ev.id)+'" data-occur-date="'+escapeHtml(ev.date)+'">+ Google Agenda</button>'+'</article>').join('');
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
 function renderAll(){if(!state)return;renderServices();renderNotices();renderHomeBirthdays();renderEvents();renderToday();renderChurch();refreshAlertStatus();}
 function storeData(payload){try{localStorage.setItem(LS,JSON.stringify(payload));}catch(e){}}
 function loadStored(){try{const data=JSON.parse(localStorage.getItem(LS)||'null');if(validConfig(data)){state=data;renderAll();}}catch(e){}}
 async function loadLive(force){if(!force&&Date.now()-lastFetch<60000)return;lastFetch=Date.now();
  const links=[RAW+'?v='+Math.floor(Date.now()/60000),'./data/site.json?t='+Math.floor(Date.now()/60000)];
  let updated=false;for(const url of links){try{const res=await fetch(url,{cache:'no-store'});if(!res.ok)throw new Error('HTTP '+res.status);const data=await res.json();if(!validConfig(data))throw new Error('Dados inválidos');const old=state&&state.updatedAt||'';state=data;storeData(data);renderAll();updated=true;if(old&&old!==data.updatedAt)toast('Informações da igreja atualizadas.');break;}catch(e){console.info('Fonte temporariamente indisponível:',url.split('?')[0]);}}
  $('connection').classList.toggle('offline',!updated);
  $('connection').innerHTML=updated?'<span class="status-dot"></span> Conectado':'<span class="status-dot"></span> Offline';
  if(updated)showTodaysAlerts(false);
 }
 function copyText(value){
  if(navigator.clipboard&&window.isSecureContext)return navigator.clipboard.writeText(value);
  return new Promise((resolve,reject)=>{const el=document.createElement('textarea');el.value=value;el.setAttribute('readonly','');el.style.position='fixed';el.style.opacity='0';document.body.appendChild(el);el.select();let ok=false;try{ok=document.execCommand('copy');}catch(e){}document.body.removeChild(el);ok?resolve():reject(new Error('Copiar indisponível'));});
 }

 function openServiceOnCalendar(id){
  const s=allServices().find(x=>x.id===id);if(!s){toast('Culto não encontrado.');return;}
  const upcoming=nextOccurrence(s);if(!upcoming){toast('Não encontramos próxima data.');return;}
  const recurrence=id==='dom-ceia'?'RRULE:FREQ=MONTHLY;BYDAY=2SU':'RRULE:FREQ=WEEKLY;BYDAY='+['SU','MO','TU','WE','TH','FR','SA'][Number(s.weekday)];
  openCalendar({...upcoming.occurrence,recurrence});
 }
 function openEventOnCalendar(id,date){
  const ev=(state.events||[]).find(x=>x.id===id);
  if(ev){openCalendar({...ev,area:ev.area||'vma',duration:Number(ev.duration)||90});return;}
  const svc=allServices().find(x=>x.id===id);
  if(svc&&date){const o=occurrenceLocal(svc,date);if(o){openCalendar(o);return;}}
  const b=(state.birthdays||[]).find(x=>(x.id||'aniv-'+x.name)===id);
  if(b){openCalendar({title:'Aniversário de '+b.name,date:date||agendaMonth+'-'+pad(b.day),area:'vma',body:'Lembrar de parabenizar e orar por '+b.name,recurrence:'RRULE:FREQ=YEARLY'});return;}
  toast('Evento não encontrado.');
 }
 function openNoticeOnCalendar(id){
  const n=(state.notices||[]).find(x=>x.id===id);
  if(n&&n.date)openCalendar({title:'Aviso: '+n.title,date:n.date,area:'vma',body:n.body||''});
 }
 function setNav(id){document.querySelectorAll('.nav-item').forEach(a=>a.classList.toggle('current',a.dataset.nav===id));}
 function init(){
  document.addEventListener('click',ev=>{const btn=ev.target.closest('[data-cal]');if(btn){openServiceOnCalendar(btn.dataset.cal);return;}const eventBtn=ev.target.closest('[data-event-cal]');if(eventBtn){openEventOnCalendar(eventBtn.dataset.eventCal,eventBtn.dataset.occurDate);return;}const noticeBtn=ev.target.closest('[data-notice-cal]');if(noticeBtn){openNoticeOnCalendar(noticeBtn.dataset.noticeCal);return;}const area=ev.target.closest('[data-area]');if(area){agendaArea=area.dataset.area;agendaMonth='semana';renderEvents();return;}const a=ev.target.closest('[data-nav]');if(a)setNav(a.dataset.nav);maybeChimeToday();});
  $('copyPix').addEventListener('click',()=>copyText(state.church.pixKey).then(()=>toast('Chave Pix copiada. Confira o beneficiário no banco.')).catch(()=>toast('Não foi possível copiar. Selecione a chave manualmente.')));
  $('copyFullPix').addEventListener('click',()=>{const v=pixCode(state.church);if(v)copyText(v).then(()=>toast('Código Pix Copia e Cola copiado. Confirme os dados no banco.')).catch(()=>toast('Não foi possível copiar automaticamente.'));});
  $('closeDialog').addEventListener('click',()=>$('installDialog').close());
  $('agendaMonth').addEventListener('change',e=>{agendaMonth=e.target.value;renderEvents();});
  $('enableAlerts').addEventListener('click',requestAppAlerts);
  $('testAlertSound').addEventListener('click',()=>{soundActivated=true;playReminderTone();toast('Som de teste reproduzido (se o aparelho permitir áudio).');});
  document.addEventListener('pointerdown',()=>{soundActivated=true;}, {passive:true});
  document.addEventListener('keydown',()=>{soundActivated=true;});
  $('installBtn').addEventListener('click',()=>{if(installPrompt){installPrompt.prompt();installPrompt.userChoice.finally(()=>installPrompt=null);}else $('installDialog').showModal();});
  window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;});
  window.addEventListener('appinstalled',()=>{toast('Aplicativo adicionado à tela inicial.');$('installBanner').classList.add('hidden');});
  if(window.matchMedia('(display-mode:standalone)').matches||window.navigator.standalone)$('installBanner').classList.add('hidden');
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){renderServices();renderNotices();renderHomeBirthdays();renderEvents();renderToday();maybeChimeToday();loadLive(false);showTodaysAlerts(false);}});
  window.addEventListener('online',()=>loadLive(true));
  refreshAlertStatus();loadStored();loadLive(true);setInterval(()=>{if(!document.hidden){renderServices();renderNotices();renderHomeBirthdays();renderEvents();renderToday();maybeChimeToday();loadLive(false);showTodaysAlerts(false);}},120000);
  if('serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./service-worker.js').catch(()=>{}));
 }
 init();
})();
