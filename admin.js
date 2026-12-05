(function(){'use strict';
 const API='./api/admin';
 const $=id=>document.getElementById(id);
 const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let token='',revision='',draft=null,busy=false;
 const weekdays=['Domingo','Segunda-feira','Terça-feira','Quarta-feira','Quinta-feira','Sexta-feira','Sábado'];
 const status=(id,msg,error)=>{const e=$(id);e.textContent=msg||'';e.classList.toggle('error',!!error);};
 function reqOptions(method,body){
  const headers={'Authorization':'Basic '+btoa('admin:'+token),'Accept':'application/json'};
  if(body)headers['Content-Type']='application/json';
  return {method:method||'GET',cache:'no-store',headers,body:body?JSON.stringify(body):undefined};
 }
 async function getContent(){
  const response=await fetch(API+'?t='+Date.now(),reqOptions('GET'));
  const info=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(info.error||(response.status===401?'Senha incorreta.':'Não foi possível carregar os dados online.'));
  if(!info.data||!Number.isFinite(+info.data.version))throw new Error('Resposta inválida do servidor.');
  return {json:info.data,sha:String(info.data.version),writable:!!info.writable};
 }
 function selectTab(name){document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===name));document.querySelectorAll('[data-content]').forEach(el=>el.hidden=el.dataset.content!==name);}
 function churchFields(){document.querySelectorAll('[data-church]').forEach(input=>{input.value=draft.church[input.dataset.church]||'';});document.querySelectorAll('[data-church-check]').forEach(input=>{input.checked=!!draft.church[input.dataset.churchCheck];});}
 function renderServices(){const el=$('serviceEditor');el.innerHTML=draft.services.map((s,i)=>{
  const opts=weekdays.map((w,d)=>'<option value="'+d+'"'+(d===Number(s.weekday)?' selected':'')+'>'+w+'</option>').join('');
  return '<div class="editor-row"><div class="row-top"><strong>Culto '+(i+1)+'</strong><small class="small-note">Programação semanal</small></div><div class="editor-grid"><label>Nome do culto<input data-service="'+i+'" data-field="title" maxlength="100" value="'+esc(s.title)+'"></label><label>Dia da semana<select data-service="'+i+'" data-field="weekday">'+opts+'</select></label><label>Horário<input type="time" data-service="'+i+'" data-field="time" value="'+esc(s.time)+'"></label><label>Duração estimada (min)<input type="number" data-service="'+i+'" data-field="duration" min="15" max="480" value="'+esc(s.duration)+'"></label><label>Descrição <span class="small-note">(opcional)</span><input data-service="'+i+'" data-field="description" value="'+esc(s.description||'')+'"></label><label>Cancelar apenas nesta data <span class="small-note">(opcional)</span><input type="date" data-service="'+i+'" data-field="skipDate" value="'+esc(s.skipDate||'')+'"></label></div></div>';}).join('');}
 function renderNotices(){const el=$('noticesEditor');if(!draft.notices.length){el.innerHTML='<div class="empty-editor">Nenhum comunicado cadastrado. Clique em <strong>Novo comunicado</strong> para começar.</div>';return;}
  el.innerHTML=draft.notices.map((n,i)=>'<div class="editor-row notice-row"><div class="row-top"><strong>Comunicado '+(i+1)+'</strong><button type="button" class="delete" data-delete="notice" data-i="'+i+'">Excluir comunicado</button></div><div class="form-grid"><label class="wide">Título<input data-edit="notice" data-i="'+i+'" data-field="title" maxlength="130" value="'+esc(n.title||'')+'" placeholder="Ex.: Comunicado importante"></label><label>Tipo de aviso<select data-edit="notice" data-i="'+i+'" data-field="category">'+['Aviso','Cultos','EBD','Oração','Evento','Comunicado'].map(x=>'<option'+(n.category===x?' selected':'')+'>'+x+'</option>').join('')+'</select></label><label>Data<input data-edit="notice" data-i="'+i+'" data-field="date" type="date" value="'+esc(n.date||'')+'"></label><label class="wide">Mensagem<textarea data-edit="notice" data-i="'+i+'" data-field="body" rows="5" placeholder="Escreva a mensagem que os irmãos irão visualizar">'+esc(n.body||'')+'</textarea></label><label class="wide check-line"><input type="checkbox" data-edit-check="notice" data-i="'+i+'" data-field="active"'+(n.active!==false?' checked':'')+'> Mostrar este comunicado no aplicativo</label></div></div>').join('');}
 function renderEvents(){const el=$('eventsEditor');if(!draft.events.length){el.innerHTML='<div class="empty-editor">Nenhum evento cadastrado. Adicione um para começar.</div>';return;}
 el.innerHTML=draft.events.map((e,i)=>'<div class="editor-row event-row"><div class="row-top"><strong>Evento '+(i+1)+'</strong><button type="button" class="delete" data-delete="event" data-i="'+i+'">Excluir evento</button></div><div class="form-grid"><label class="wide">Título<input data-edit="event" data-i="'+i+'" data-field="title" maxlength="130" value="'+esc(e.title||'')+'"></label><label>Origem do evento<select data-edit="event" data-i="'+i+'" data-field="area"><option value="vma"'+(e.area!=='sede'?' selected':'')+'>Vila Maria Augusta</option><option value="sede"'+(e.area==='sede'?' selected':'')+'>Sede — São Miguel Paulista</option></select></label><label>Data inicial<input type="date" data-edit="event" data-i="'+i+'" data-field="date" value="'+esc(e.date||'')+'"></label><label>Até esta data (opcional)<input type="date" data-edit="event" data-i="'+i+'" data-field="endDate" value="'+esc(e.endDate||'')+'"></label><label>Horário <small>(deixe vazio se não informado)</small><input type="time" data-edit="event" data-i="'+i+'" data-field="time" value="'+esc(e.time||'')+'"></label><label class="wide">Informações<textarea rows="3" data-edit="event" data-i="'+i+'" data-field="body">'+esc(e.body||'')+'</textarea></label><label class="wide check-line"><input type="checkbox" data-edit-check="event" data-i="'+i+'" data-field="active"'+(e.active!==false?' checked':'')+'> Mostrar este evento no aplicativo</label></div></div>').join('');}
 function renderBirthdays(){const el=$('birthdaysEditor');if(!el)return;
  const list=draft.birthdays||[];if(!list.length){el.innerHTML='<div class="empty-editor">Nenhum aniversariante cadastrado.</div>';return;}
  el.innerHTML=list.map((b,i)=>'<div class="editor-row"><div class="row-top"><strong>Aniversariante '+(i+1)+'</strong><button type="button" class="delete" data-delete="birthday" data-i="'+i+'">Excluir</button></div><div class="form-grid"><label class="wide">Nome<input data-edit="birthday" data-i="'+i+'" data-field="name" maxlength="130" value="'+esc(b.name||'')+'"></label><label>Dia<input type="number" min="1" max="31" data-edit="birthday" data-i="'+i+'" data-field="day" value="'+esc(b.day||'')+'"></label><label>Mês<input type="number" min="1" max="12" data-edit="birthday" data-i="'+i+'" data-field="month" value="'+esc(b.month||'')+'"></label></div></div>').join('');}
 function importPastedBirthdays(){const raw=$('birthdayPaste').value, lines=raw.split(/\r?\n/), existing=new Set((draft.birthdays||[]).map(b=>b.name.trim().toLowerCase()+'-'+b.month+'-'+b.day));let imported=0;
  for(const line of lines){const parts=line.split('\t').map(x=>x.trim()).filter(Boolean);if(parts.length<2)continue;
   let day=0,month=0;for(const part of parts){let m=part.match(/\b(\d{1,2})\/(\d{1,2})(?:\/\d{2,4})?\b/);if(m){day=+m[1];month=+m[2];break;}
     m=part.match(/\b\d{4}-(\d{1,2})-(\d{1,2})\b/);if(m){day=+m[2];month=+m[1];break;}}
   const name=parts.find(x=>!/(\d{1,2}\/\d{1,2}|\d{4}-\d{1,2}-\d{1,2})/.test(x))||'';
   if(!name||day<1||day>31||month<1||month>12)continue;
   const key=name.toLowerCase()+'-'+month+'-'+day;if(existing.has(key))continue;
   existing.add(key);draft.birthdays.push({id:'aniversario-'+Date.now()+'-'+imported,name,day,month,active:true});imported++;
  }
  renderBirthdays();$('birthdayImportStatus').textContent=imported+' aniversariante(s) importado(s). Clique em Publicar para enviar ao aplicativo.';
 }

 function renderForm(){draft.birthdays=draft.birthdays||[];renderServices();renderNotices();renderEvents();renderBirthdays();churchFields();}
 function updateField(e){const t=e.target;
  if(t.dataset.service!==undefined){const id=Number(t.dataset.service),field=t.dataset.field;draft.services[id][field]=field==='weekday'||field==='duration'?Number(t.value):t.value;return;}
  if(t.dataset.church!==undefined){draft.church[t.dataset.church]=t.value;return;}
  if(t.dataset.churchCheck!==undefined){draft.church[t.dataset.churchCheck]=!!t.checked;return;}
  if(t.dataset.edit){const arr=t.dataset.edit==='notice'?draft.notices:t.dataset.edit==='birthday'?draft.birthdays:draft.events;const record=arr[Number(t.dataset.i)];if(record)record[t.dataset.field]=['day','month'].includes(t.dataset.field)?Number(t.value):t.value;return;}
  if(t.dataset.editCheck){const arr=t.dataset.editCheck==='notice'?draft.notices:t.dataset.editCheck==='birthday'?draft.birthdays:draft.events;const record=arr[Number(t.dataset.i)];if(record)record[t.dataset.field]=t.checked;}
 }
 function localDate(){return new Date().toLocaleDateString('en-CA',{timeZone:'America/Sao_Paulo'}).replace(/\//g,'-');}
 function validate(){
  for(const s of draft.services){if(!s.title||!/^\d{2}:\d{2}$/.test(s.time)||s.weekday<0||s.weekday>6)throw new Error('Preencha corretamente o nome, dia e horário de todos os cultos.');}
  for(const n of draft.notices){if(!n.title.trim()||!n.body.trim()||!n.date)throw new Error('Comunicado sem título, data ou mensagem. Complete-o ou exclua-o.');}
  for(const e of draft.events){if(!e.title.trim()||!e.date)throw new Error('Evento sem título ou data. Complete-o ou exclua-o.');if(e.endDate&&e.endDate<e.date)throw new Error('A data final não pode anteceder o evento.');}for(const b of draft.birthdays||[]){if(!b.name||b.day<1||b.day>31||b.month<1||b.month>12)throw new Error('Aniversariante precisa de nome, dia e mês válidos.');}
  if(!/^\d{14}$/.test((draft.church.pixKey||'').replace(/\D/g,'')))throw new Error('A chave Pix CNPJ deve ter 14 dígitos.');
  if(draft.church.pixVerified&&(!draft.church.pixMerchantName.trim()||!draft.church.pixMerchantCity.trim()))throw new Error('Para habilitar o Pix completo, confira o nome e a cidade do beneficiário.');
 }
 async function login(){if(busy)return;
  const t=$('githubToken').value.trim();if(!t){status('loginStatus','Informe a senha do administrador.',true);return;}
  token=t;busy=true;$('loginBtn').disabled=true;status('loginStatus','Entrando no painel…');
  try{
   const loaded=await getContent();draft=loaded.json;revision=loaded.sha;
   $('githubUser').textContent='administrador da igreja';$('authBadge').textContent='Acesso autorizado';
   $('loginPanel').hidden=true;$('editorPanel').hidden=false;$('githubToken').value='';
   renderForm();selectTab('cultos');
   status('publishStatus',loaded.writable?'Pronto para preparar publicações pelo GitHub.':'Leitura habilitada. Publicação precisa da configuração da credencial de escrita na Vercel.',!loaded.writable);
  }catch(e){token='';status('loginStatus',e.message||'Falha ao entrar.',true);}
  finally{busy=false;$('loginBtn').disabled=false;}
 }
 async function publish(){
  if(busy||!token||!draft)return;
  try{validate();}catch(e){status('publishStatus',e.message,true);return;}
  const info='Na próxima tela, entre na conta GitHub da igreja e clique em "Submit new issue" (Criar solicitação). O GitHub publicará os avisos automaticamente. Deseja continuar?';
  if(!window.confirm(info))return;
  const payload=JSON.stringify(draft,null,2);
  // The issue contains only public church content. Authorization is enforced by the GitHub workflow.
  let compressed='';try{if('CompressionStream' in window){const input=new TextEncoder().encode(payload);const cs=new CompressionStream('gzip');const output=new Response(cs.readable).arrayBuffer();const writer=cs.writable.getWriter();await writer.write(input);await writer.close();const bytes=new Uint8Array(await output);let bin='';for(const byte of bytes)bin+=String.fromCharCode(byte);compressed=btoa(bin);}}catch(e){console.info('Compactação indisponível',e);}
  const body=compressed?('Solicitação de atualização da agenda da igreja.\n\n<!--AD_VMA_GZIP_START-->\n'+compressed+'\n<!--AD_VMA_GZIP_END-->\n'):'Atualização das informações públicas do aplicativo AD Vila Maria Augusta.\n\n'+
    '<!--AD_VMA_JSON_START-->\n'+payload+'\n<!--AD_VMA_JSON_END-->\n\n'+
    'Gerado pelo painel da igreja. A publicação é aceita somente da conta autorizada.';
  const title='[AD-VMA] Publicar alterações — '+new Date().toLocaleString('pt-BR');
  const url='https://github.com/dp2comunicacoes-hub/grupo-louvor-vma/issues/new?title='+
     encodeURIComponent(title)+'&body='+encodeURIComponent(body);
  if(url.length>7800){
   // Rare fallback for very large numbers of notices: edit the JSON file directly in GitHub.
   try{
     await navigator.clipboard.writeText(payload);
     window.open('https://github.com/dp2comunicacoes-hub/grupo-louvor-vma/edit/ad-vma-igreja/data/site.json','_blank','noopener');
     status('publishStatus','Conteúdo muito grande para a confirmação automática. O JSON foi copiado. Na página do GitHub, substitua o conteúdo por ele e clique em Commit changes.',false);
   }catch(e){status('publishStatus','A solicitação ficou grande. Use o GitHub para editar data/site.json e confirme a alteração.',true);}
   return;
  }
  window.open(url,'_blank','noopener');
  status('publishStatus','Abrimos o GitHub em outra aba. Clique no botão verde "Submit new issue" para confirmar a publicação. O processo leva alguns instantes; depois atualize esta página.',false);
 }

 function init(){
  $('loginBtn').addEventListener('click',login);
  $('githubToken').addEventListener('keydown',e=>{if(e.key==='Enter')login();});
  $('logoutBtn').addEventListener('click',()=>{token='';revision='';draft=null;$('loginPanel').hidden=false;$('editorPanel').hidden=true;$('authBadge').textContent='Acesso restrito';status('loginStatus','Sessão encerrada.',false);});
  document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>selectTab(b.dataset.tab)));
  $('editorPanel').addEventListener('input',updateField);
  $('editorPanel').addEventListener('change',updateField);
  $('addNotice').addEventListener('click',()=>{draft.notices.unshift({id:'aviso-'+Date.now(),title:'',body:'',category:'Aviso',date:localDate(),active:true});renderNotices();selectTab('avisos');$('noticesEditor').querySelector('input')?.focus();});
  $('addEvent').addEventListener('click',()=>{draft.events.unshift({id:'evento-'+Date.now(),title:'',body:'',date:localDate(),time:'19:30',area:'vma',active:true});renderEvents();selectTab('eventos');$('eventsEditor').querySelector('input')?.focus();});
  $('editorPanel').addEventListener('click',e=>{const btn=e.target.closest('[data-delete]');if(!btn)return;if(!window.confirm('Excluir este registro do aplicativo? A exclusão só será efetivada ao publicar.'))return;const arr=btn.dataset.delete==='notice'?draft.notices:btn.dataset.delete==='birthday'?draft.birthdays:draft.events;arr.splice(Number(btn.dataset.i),1);btn.dataset.delete==='notice'?renderNotices():btn.dataset.delete==='birthday'?renderBirthdays():renderEvents();});
  $('addBirthday').addEventListener('click',()=>{draft.birthdays.push({id:'aniversario-'+Date.now(),name:'',day:1,month:1,active:true});renderBirthdays();selectTab('aniversarios');});
  $('importBirthdays').addEventListener('click',importPastedBirthdays);
  $('publishBtn').addEventListener('click',publish);
  window.addEventListener('beforeunload',()=>{token='';});
 }
 init();
})();
