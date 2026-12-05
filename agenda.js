/* Agenda e alertas — AD Vila Maria Augusta. Sem arquivos .ics. */
(function(){
'use strict';
const STORE='advma_content_backup_v1';
const BIRTHDAYS='advma_birthdays_private_v1';
const SETTINGS='advma_alerts_v1';
const SEEN='advma_alerts_seen_v1';
const DAYS=['SU','MO','TU','WE','TH','FR','SA'];
const pad=n=>String(n).padStart(2,'0');
const $=id=>document.getElementById(id);
let data=null, roster=[], seen=[], permissionAsked=false;
function localNow(){
 const o={};
 try{new Intl.DateTimeFormat('en-US',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date()).forEach(p=>o[p.type]=p.value);}
 catch(e){const d=new Date();return{y:d.getFullYear(),m:d.getMonth()+1,d:d.getDate(),h:d.getHours(),min:d.getMinutes()};}
 return {y:+o.year,m:+o.month,d:+o.day,h:+o.hour,min:+o.minute};
}
function asDate(y,m,d){return new Date(Date.UTC(y,m-1,d));}
function ymd(d){return ''+d.getUTCFullYear()+pad(d.getUTCMonth()+1)+pad(d.getUTCDate());}
function isoDate(d){return ''+d.getUTCFullYear()+'-'+pad(d.getUTCMonth()+1)+'-'+pad(d.getUTCDate());}
function localStamp(d,hm){return ymd(d)+'T'+(hm||'09:00').replace(':','')+'00';}
function offsetDate(d,n){return new Date(d.getTime()+n*86400000);}
function nextService(s){
 const n=localNow(),base=asDate(n.y,n.m,n.d),hr=String(s.time||'19:30').split(':').map(Number);
 let diff=(((+s.weekday-base.getUTCDay())%7)+7)%7;
 if(diff===0 && ((hr[0]||0)*60+(hr[1]||0))<=n.h*60+n.min)diff=7;
 let day=offsetDate(base,diff);
 if(s.skipDate && s.skipDate===isoDate(day))day=offsetDate(day,7);
 return day;
}
function durationEnd(date,time,minutes){
 const x=String(time||'09:00').split(':').map(Number);
 return new Date(date.getTime()+((x[0]||0)*60+(x[1]||0)+minutes)*60000);
}
function gcal(o){
 const url=new URL('https://calendar.google.com/calendar/render');
 url.searchParams.set('action','TEMPLATE');
 url.searchParams.set('text',o.title);
 url.searchParams.set('dates',o.start+'/'+o.end);
 url.searchParams.set('ctz','America/Sao_Paulo');
 if(o.description)url.searchParams.set('details',o.description);
 if(o.location)url.searchParams.set('location',o.location);
 if(o.recur)url.searchParams.set('recur',o.recur);
 window.open(url.toString(),'_blank','noopener,noreferrer');
}
function inform(s){
 const el=$('agendaInfo');if(el)el.textContent=s;
}
function addService(id){
 const s=data&&data.services&&data.services.find(x=>String(x.id)===String(id));
 if(!s){inform('Carregando programação. Tente novamente.');return;}
 const day=nextService(s),time=s.time||'19:30',end=durationEnd(day,time,Math.max(30,Number(s.duration)||90));
 gcal({title:s.title+' — AD Vila Maria Augusta',start:localStamp(day,time),end:localStamp(end,pad(end.getUTCHours())+':'+pad(end.getUTCMinutes())),recur:'RRULE:FREQ=WEEKLY;BYDAY='+DAYS[s.weekday],description:'Culto semanal da Assembleia de Deus — Vila Maria Augusta. Confirme e salve na sua agenda.',location:data.church&&data.church.address||''});
 inform('O Google Agenda abriu com os detalhes. Confirme em Salvar. Nenhum arquivo será baixado.');
}
function addEvent(idx,kind){
 const e=data&&data[kind]&&data[kind][idx];if(!e||!e.date)return;
 const p=String(e.date).slice(0,10).split('-').map(Number),day=asDate(p[0],p[1],p[2]);
 if(kind==='notices'){
  gcal({title:'Aviso da igreja: '+(e.title||'Comunicado'),start:ymd(day),end:ymd(offsetDate(day,1)),description:e.body||'',location:data.church&&data.church.address||''});
 }else{
  const time=e.time||'09:00',end=durationEnd(day,time,Math.max(30,Number(e.duration)||90));
  gcal({title:e.title||'Evento da igreja',start:localStamp(day,time),end:localStamp(end,pad(end.getUTCHours())+':'+pad(end.getUTCMinutes())),description:e.body||'',location:data.church&&data.church.address||''});
 }
 inform('Evento preparado no Google Agenda. Confirme em Salvar.');
}
function nextBirthday(b){
 const n=localNow(),p=String(b.birthdate||'').match(/(\d\d)-(\d\d)$/);
 if(!p)return null;let d=asDate(n.y,+p[1],+p[2]);
 if(ymd(d)<ymd(asDate(n.y,n.m,n.d)))d=asDate(n.y+1,+p[1],+p[2]);
 return d;
}
function addBirthday(idx){
 const b=roster[idx],day=b&&nextBirthday(b);if(!day)return;
 gcal({title:'🎂 Aniversário de '+b.name,start:ymd(day),end:ymd(offsetDate(day,1)),recur:'RRULE:FREQ=YEARLY',description:'Lembrar de parabenizar e orar por '+b.name});
 inform('Aniversário preparado no Google Agenda. Confirme em Salvar.');
}
function readData(){
 try{const d=JSON.parse(localStorage.getItem(STORE)||'null');if(d&&Array.isArray(d.services)&&Array.isArray(d.notices)&&Array.isArray(d.events))data=d;}catch(e){}
}
function readPrivate(){
 try{const a=JSON.parse(localStorage.getItem(BIRTHDAYS)||'[]');roster=Array.isArray(a)?a.filter(x=>x&&x.name&&/^\d\d-\d\d$/.test(x.birthdate)):[];}catch(e){roster=[];}
 try{seen=JSON.parse(localStorage.getItem(SEEN)||'[]');if(!Array.isArray(seen))seen=[];}catch(e){seen=[];}
}
function setupUI(){
 const weekly=$('cultos'),special=$('eventos');if(!weekly)return;
 const box=document.createElement('section');
 box.className='section-section';box.id='lembretes';
 box.innerHTML='<div class="section-heading"><span class="eyebrow">AVISOS E LEMBRETES</span><h2>Receba notificações</h2><p>Ative com sua permissão para receber alertas de cultos, comunicados, eventos e aniversários.</p></div><div class="advma-alert-card"><div class="advma-alert-head"><span class="advma-bell" aria-hidden="true">🔔</span><div><strong>Fique por dentro da programação</strong><p>As notificações deste site são exibidas enquanto o app está aberto. Com o app fechado, use os lembretes do Google Agenda.</p></div></div><button id="agendaEnable" type="button" class="primary-button">Ativar notificações</button><p id="agendaStatus" class="advma-small" role="status"></p><p id="agendaInfo" class="advma-small" role="status">Ao tocar em + Agenda, o Google Agenda abrirá para você confirmar o evento, sem baixar arquivos.</p></div>';
 weekly.insertAdjacentElement('afterend',box);
 const birthday=document.createElement('section');birthday.className='section-section';birthday.id='aniversariantes';
 birthday.innerHTML='<div class="section-heading"><span class="eyebrow">DATAS ESPECIAIS</span><h2>Aniversariantes</h2><p>Seus aniversariantes ficam somente neste dispositivo, sem publicar nomes e datas no site.</p></div><div class="advma-birth-card"><div id="advmaBirthList"></div><label class="advma-import">Carregar lista privada (.json)<input type="file" id="advmaBirthImport" accept=".json,application/json" hidden></label><p class="advma-small">Use o backup JSON do aplicativo de aniversariantes da igreja. O ano de nascimento não será guardado nesta versão.</p></div>';
 if(special)special.insertAdjacentElement('afterend',birthday);else box.insertAdjacentElement('afterend',birthday);
 const st=document.createElement('style');st.textContent='.advma-alert-card,.advma-birth-card{background:var(--surface,#fff);border:1px solid #dce6ef;border-radius:17px;padding:18px;box-shadow:0 5px 18px #1c44600b}.advma-alert-head{display:flex;align-items:flex-start;gap:13px;margin-bottom:16px}.advma-alert-head strong{display:block;font-size:15px;color:#233e5d}.advma-alert-head p,.advma-small{font-size:12px;line-height:1.6;color:#5d6f82;margin:6px 0}.advma-bell{display:grid;place-items:center;background:#e9f2fb;border-radius:12px;min-width:43px;height:43px;font-size:20px}.advma-alert-card .primary-button{width:100%;cursor:pointer}.advma-birth-row{display:flex;align-items:center;justify-content:space-between;padding:12px 0;gap:9px;border-bottom:1px solid #e9edf2}.advma-birth-row:last-child{border-bottom:0}.advma-birth-row strong{display:block;font-size:13px}.advma-birth-row small{display:block;margin-top:3px;color:#738192}.advma-mini-btn,.advma-import{border:1px solid #b7cde3;border-radius:10px;padding:9px 11px;background:#fff;color:#204a7b;font-weight:700;font-size:12px;cursor:pointer;display:inline-block}.advma-import{margin-top:15px;text-align:center;width:100%;box-sizing:border-box}.advma-secondary-cal{margin-top:10px;border:1px solid #c6d5e7;border-radius:9px;background:#fff;color:#204a7b;padding:7px 10px;font-size:11px;font-weight:700;cursor:pointer}.advma-birth-empty{color:#65798d;font-size:13px;line-height:1.5}.advma-muted{font-size:11px;color:#738192;margin-top:8px}';document.head.appendChild(st);
 $('agendaEnable').addEventListener('click',enable);
 $('advmaBirthImport').addEventListener('change',importPrivate);
 updateStatus();renderBirthdays();
}
function updateStatus(){
 const el=$('agendaStatus'),button=$('agendaEnable');if(!el||!button)return;
 const ok=('Notification' in window)&&Notification.permission==='granted'&&localStorage.getItem(SETTINGS)==='true';
 if(ok){button.textContent='Notificações ativadas';el.textContent='Permissão concedida. Acompanhe as notificações enquanto estiver usando o app.';}
 else if('Notification' in window&&Notification.permission==='denied'){button.textContent='Notificações bloqueadas';el.textContent='Permita notificações nas configurações do navegador para este site.';}
 else{button.textContent='Ativar notificações';el.textContent='Você escolhe se deseja receber os alertas. A permissão será solicitada ao tocar no botão.';}
}
async function enable(){
 if(!('Notification' in window)){inform('Este navegador não oferece notificações para este site. Use os lembretes do Google Agenda.');return;}
 if(Notification.permission==='denied'){updateStatus();return;}
 try{
  const result=Notification.permission==='granted'?'granted':await Notification.requestPermission();
  permissionAsked=true;
  if(result==='granted'){localStorage.setItem(SETTINGS,'true');await notify('Notificações ativadas','Os lembretes aparecem enquanto este aplicativo estiver aberto.');runAlerts();}
  updateStatus();
 }catch(e){inform('Não foi possível ativar as notificações neste navegador.');}
}
async function notify(title,body,tag){
 if(!('Notification' in window)||Notification.permission!=='granted')return;
 const options={body:String(body||'').slice(0,200),icon:'./assets/icon-192.png',tag:tag||'advma-confirmacao'};
 try{
  if('serviceWorker' in navigator){const reg=await navigator.serviceWorker.ready;await reg.showNotification(title,options);}
  else new Notification(title,options);
 }catch(e){try{new Notification(title,options);}catch(_){}}
}
function markOnce(key,title,body){
 if(seen.includes(key))return;
 seen.push(key);if(seen.length>500)seen=seen.slice(-400);
 try{localStorage.setItem(SEEN,JSON.stringify(seen));}catch(e){}
 notify(title,body,key);
}
function runAlerts(){
 if(!data||!('Notification' in window)||Notification.permission!=='granted'||localStorage.getItem(SETTINGS)!=='true')return;
 const n=localNow(),nowM=n.h*60+n.min,today=ymd(asDate(n.y,n.m,n.d));
 (data.services||[]).forEach(s=>{
  if(+s.weekday!==asDate(n.y,n.m,n.d).getUTCDay()||s.skipDate===isoDate(asDate(n.y,n.m,n.d)))return;
  const t=String(s.time||'19:30').split(':').map(Number),mins=t[0]*60+t[1];
  if(nowM>=mins-60&&nowM<mins)markOnce('culto-'+today+'-'+s.id,'Culto em breve: '+s.title,'Hoje às '+s.time+' — AD Vila Maria Augusta');
 });
 (data.notices||[]).forEach(n=>{if(n.active!==false&&n.date===isoDate(asDate(localNow().y,localNow().m,localNow().d)))markOnce('aviso-'+n.id+'-'+n.date,n.title||'Aviso da igreja',n.body||'Veja o comunicado no aplicativo.');});
 (data.events||[]).forEach(e=>{if(e.active!==false&&e.date===isoDate(asDate(n.y,n.m,n.d)))markOnce('evento-'+e.id+'-'+e.date,e.title||'Evento na igreja',e.body||'Evento especial programado para hoje.');});
 roster.forEach(b=>{if(b.birthdate===pad(n.m)+'-'+pad(n.d))markOnce('aniversario-'+today+'-'+b.name,'🎂 Aniversário hoje!','Hoje é aniversário de '+b.name+'.');});
}
function renderBirthdays(){
 const el=$('advmaBirthList');if(!el)return;
 if(!roster.length){el.innerHTML='<p class="advma-birth-empty">Nenhum aniversariante carregado neste aparelho. Importe uma vez sua lista privada para habilitar os lembretes.</p>';return;}
 const arr=roster.map((b,i)=>({b,i,d:nextBirthday(b)})).filter(x=>x.d).sort((a,b)=>a.d-b.d).slice(0,8);
 el.replaceChildren();
 const t=document.createElement('p');t.className='advma-small';t.textContent=roster.length+' aniversariante(s) salvos neste dispositivo. Próximas datas:';el.appendChild(t);
 arr.forEach(x=>{
  const row=document.createElement('div');row.className='advma-birth-row';
  const left=document.createElement('div'),strong=document.createElement('strong'),small=document.createElement('small');
  strong.textContent=x.b.name;small.textContent=pad(x.d.getUTCDate())+'/'+pad(x.d.getUTCMonth()+1);
  left.append(strong,small);
  const btn=document.createElement('button');btn.type='button';btn.className='advma-mini-btn';btn.dataset.birthdayCal=String(x.i);btn.textContent='+ Agenda';
  row.append(left,btn);el.appendChild(row);
 });
}
async function importPrivate(ev){
 const file=ev.target.files&&ev.target.files[0];if(!file)return;
 try{
  const json=JSON.parse(await file.text()),persons=Array.isArray(json)?json:json.people;
  if(!Array.isArray(persons))throw Error('O arquivo não contém a lista de aniversariantes.');
  const clean=[],keys=new Set();
  persons.forEach(p=>{
   const name=String(p.name||'').trim(),date=String(p.birthdate||p.date||'');
   const m=date.match(/(?:^\d{4}-)?(\d\d)-(\d\d)$/);
   if(!name||!m||+m[1]<1||+m[1]>12||+m[2]<1||+m[2]>31)return;
   const key=name.toLocaleLowerCase('pt-BR')+'|'+m[1]+'-'+m[2];if(keys.has(key))return;keys.add(key);
   clean.push({name,birthdate:m[1]+'-'+m[2]});
  });
  if(!clean.length)throw Error('Nenhum nome e aniversário válido foi encontrado.');
  localStorage.setItem(BIRTHDAYS,JSON.stringify(clean));roster=clean;renderBirthdays();runAlerts();
  inform(clean.length+' aniversariantes guardados apenas neste dispositivo. Nenhum dado foi enviado ao site.');
 }catch(e){inform('Não foi possível ler a lista: '+(e.message||'formato inválido'));}
 finally{ev.target.value='';}
}
function addCalButton(parent,type,idx){
 if(parent.querySelector('.advma-secondary-cal'))return;
 const button=document.createElement('button');button.className='advma-secondary-cal';button.type='button';button.textContent='+ Google Agenda';
 button.dataset.calendarType=type;button.dataset.calendarIndex=String(idx);parent.appendChild(button);
}
function syncExtra(){
 readData();
 if(!data)return;
 const notices=data.notices.filter(x=>x.active!==false).slice().sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
 document.querySelectorAll('#notices .notice-card').forEach((card,i)=>{const idx=data.notices.indexOf(notices[i]);if(idx>=0&&notices[i].date)addCalButton(card,'notices',idx);});
 const n=localNow(),today=isoDate(asDate(n.y,n.m,n.d));
 const events=data.events.filter(e=>e.active!==false&&String(e.date||'')>=today).slice().sort((a,b)=>String(a.date).localeCompare(String(b.date)));
 document.querySelectorAll('#events .event-card').forEach((card,i)=>{const idx=data.events.indexOf(events[i]);if(idx>=0&&events[i].date)addCalButton(card,'events',idx);});
 runAlerts();
}
function captureClick(ev){
 const el=ev.target.closest&&ev.target.closest('[data-cal],[data-calendar-type],[data-birthday-cal]');
 if(!el)return;
 ev.preventDefault();ev.stopImmediatePropagation();
 if(el.hasAttribute('data-cal'))addService(el.getAttribute('data-cal'));
 else if(el.hasAttribute('data-birthday-cal'))addBirthday(+el.dataset.birthdayCal);
 else addEvent(+el.dataset.calendarIndex,el.dataset.calendarType);
}
window.VMAAgenda={addService:addService};
function start(){
 readPrivate();readData();setupUI();
 document.addEventListener('click',captureClick,true);
 let pending=false;
 const observer=new MutationObserver(()=>{if(pending)return;pending=true;setTimeout(()=>{pending=false;syncExtra();},300);});
 ['services','notices','events'].forEach(id=>{const el=$(id);if(el)observer.observe(el,{childList:true});});
 syncExtra();setInterval(syncExtra,60000);
 window.addEventListener('storage',()=>{readData();readPrivate();renderBirthdays();syncExtra();});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();