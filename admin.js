(function(){'use strict';
 const OWNER='dp2comunicacoes-hub',REPO='grupo-louvor-vma',BRANCH='ad-vma-igreja';
 const PATH='data/site.json',API='https://api.github.com/repos/'+OWNER+'/'+REPO+'/contents/'+PATH;
 const $=id=>document.getElementById(id);
 const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let token='',revision='',draft=null,busy=false;
 const weekdays=['Domingo','Segunda-feira','Terça-feira','Quarta-feira','Quinta-feira','Sexta-feira','Sábado'];
 const status=(id,msg,error)=>{const e=$(id);e.textContent=msg||'';e.classList.toggle('error',!!error);};
 function encode64(text){const b=new TextEncoder().encode(text);let bin='';for(let i=0;i<b.length;i++)bin+=String.fromCharCode(b[i]);return btoa(bin);}
 function decode64(b64){const bin=atob(b64.replace(/\s+/g,'')),bytes=Uint8Array.from(bin,c=>c.charCodeAt(0));return new TextDecoder('utf-8').decode(bytes);}
 function reqOptions(method,body){const x={method:method||'GET',cache:'no-store',headers:{'Authorization':'Bearer '+token,'Accept':'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'}};if(body){x.headers['Content-Type']='application/json';x.body=JSON.stringify(body);}return x;}
 async function getContent(){const response=await fetch(API+'?ref='+encodeURIComponent(BRANCH)+'&t='+Date.now(),reqOptions('GET'));if(!response.ok)throw new Error(response.status===401||response.status===403?'Acesso negado. Verifique o token e a permissão Contents (leitura e escrita).':'Não foi possível carregar o arquivo público: HTTP '+response.status);const info=await response.json();if(!info.content||!info.sha)throw new Error('Arquivo não encontrado no formato esperado.');return {json:JSON.parse(decode64(info.content)),sha:info.sha};}
 function selectTab(name){document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===name));document.querySelectorAll('[data-content]').forEach(el=>el.hidden=el.dataset.content!==name);}
 function churchFields(){document.querySelectorAll('[data-church]').forEach(input=>{input.value=draft.church[input.dataset.church]||'';});document.querySelectorAll('[data-church-check]').forEach(input=>{input.checked=!!draft.church[input.dataset.churchCheck];});}
 function renderServices(){const el=$('serviceEditor');el.innerHTML=draft.services.map((s,i)=>{
  const opts=weekdays.map((w,d)=>'<option value="'+d+'"'+(d===Number(s.weekday)?' selected':'')+'>'+w+'</option>').join('');
  return '<div class="editor-row"><div class="row-top"><strong>Culto '+(i+1)+'</strong><small class="small-note">Programação semanal</small></div><div class="editor-grid"><label>Nome do culto<input data-service="'+i+'" data-field="title" maxlength="100" value="'+esc(s.title)+'"></label><label>Dia da semana<select data-service="'+i+'" data-field="weekday">'+opts+'</select></label><label>Horário<input type="time" data-service="'+i+'" data-field="time" value="'+esc(s.time)+'"></label><label>Duração estimada (min)<input type="number" data-service="'+i+'" data-field="duration" min="15" max="480" value="'+esc(s.duration)+'"></label><label>Descrição <span class="small-note">(opcional)</span><input data-service="'+i+'" data-field="description" value="'+esc(s.description||'')+'"></label></div></div>';}).join('');}
 function renderNotices(){const el=$('noticesEditor');if(!draft.notices.length){el.innerHTML='<div class="empty-editor">Nenhum comunicado cadastrado. Clique em <strong>Novo comunicado</strong> para começar.</div>';return;}
  el.innerHTML=draft.notices.map((n,i)=>'<div class="editor-row notice-row"><div class="row-top"><strong>Comunicado '+(i+1)+'</strong><button type="button" class="delete" data-delete="notice" data-i="'+i+'">Excluir comunicado</button></div><div class="form-grid"><label class="wide">Título<input data-edit="notice" data-i="'+i+'" data-field="title" maxlength="130" value="'+esc(n.title||'')+'" placeholder="Ex.: Comunicado importante"></label><label>Tipo de aviso<select data-edit="notice" data-i="'+i+'" data-field="category">'+['Aviso','Cultos','EBD','Oração','Evento','Comunicado'].map(x=>'<option'+(n.category===x?' selected':'')+'>'+x+'</option>').join('')+'</select></label><label>Data<input data-edit="notice" data-i="'+i+'" data-field="date" type="date" value="'+esc(n.date||'')+'"></label><label class="wide">Mensagem<textarea data-edit="notice" data-i="'+i+'" data-field="body" rows="5" placeholder="Escreva a mensagem que os irmãos irão visualizar">'+esc(n.body||'')+'</textarea></label><label class="wide check-line"><input type="checkbox" data-edit-check="notice" data-i="'+i+'" data-field="active"'+(n.active!==false?' checked':'')+'> Mostrar este comunicado no aplicativo</label></div></div>').join('');}
 function renderEvents(){const el=$('eventsEditor');if(!draft.events.length){el.innerHTML='<div class="empty-editor">Nenhum evento especial cadastrado. Adicione um para começar.</div>';return;}
 el.innerHTML=draft.events.map((e,i)=>'<div class="editor-row event-row"><div class="row-top"><strong>Evento '+(i+1)+'</strong><button type="button" class="delete" data-delete="event" data-i="'+i+'">Excluir evento</button></div><div class="form-grid"><label class="wide">Título<input data-edit="event" data-i="'+i+'" data-field="title" maxlength="130" value="'+esc(e.title||'')+'" placeholder="Ex.: Santa Ceia"></label><label>Data do evento<input type="date" data-edit="event" data-i="'+i+'" data-field="date" value="'+esc(e.date||'')+'"></label><label>Horário<input type="time" data-edit="event" data-i="'+i+'" data-field="time" value="'+esc(e.time||'')+'"></label><label class="wide">Informações<textarea rows="4" data-edit="event" data-i="'+i+'" data-field="body" placeholder="Informações para os irmãos">'+esc(e.body||'')+'</textarea></label><label class="wide check-line"><input type="checkbox" data-edit-check="event" data-i="'+i+'" data-field="active"'+(e.active!==false?' checked':'')+'> Mostrar este evento no aplicativo</label></div></div>').join('');}
 function renderForm(){renderServices();renderNotices();renderEvents();churchFields();}
 function updateField(e){const t=e.target;
  if(t.dataset.service!==undefined){const id=Number(t.dataset.service),field=t.dataset.field;draft.services[id][field]=field==='weekday'||field==='duration'?Number(t.value):t.value;return;}
  if(t.dataset.church!==undefined){draft.church[t.dataset.church]=t.value;return;}
  if(t.dataset.churchCheck!==undefined){draft.church[t.dataset.churchCheck]=!!t.checked;return;}
  if(t.dataset.edit){const arr=t.dataset.edit==='notice'?draft.notices:draft.events;const record=arr[Number(t.dataset.i)];if(record)record[t.dataset.field]=t.value;return;}
  if(t.dataset.editCheck){const arr=t.dataset.editCheck==='notice'?draft.notices:draft.events;const record=arr[Number(t.dataset.i)];if(record)record[t.dataset.field]=t.checked;}
 }
 function localDate(){return new Date().toLocaleDateString('en-CA',{timeZone:'America/Sao_Paulo'}).replace(/\//g,'-');}
 function validate(){
  for(const s of draft.services){if(!s.title||!/^\d{2}:\d{2}$/.test(s.time)||s.weekday<0||s.weekday>6)throw new Error('Preencha corretamente o nome, dia e horário de todos os cultos.');}
  for(const n of draft.notices){if(!n.title.trim()||!n.body.trim()||!n.date)throw new Error('Comunicado sem título, data ou mensagem. Complete-o ou exclua-o.');}
  for(const e of draft.events){if(!e.title.trim()||!e.date)throw new Error('Evento sem título ou data. Complete-o ou exclua-o.');}
  if(!/^\d{14}$/.test((draft.church.pixKey||'').replace(/\D/g,'')))throw new Error('A chave Pix CNPJ deve ter 14 dígitos.');
  if(draft.church.pixVerified&&(!draft.church.pixMerchantName.trim()||!draft.church.pixMerchantCity.trim()))throw new Error('Para habilitar o Pix completo, confira o nome e a cidade do beneficiário.');
 }
 async function login(){if(busy)return;const t=$('githubToken').value.trim();if(!t){status('loginStatus','Informe seu token de acesso.',true);return;}
  token=t;busy=true;$('loginBtn').disabled=true;status('loginStatus','Verificando permissão do GitHub…');
  try{
   const user=await fetch('https://api.github.com/user',reqOptions('GET'));
   if(!user.ok)throw new Error('Token inválido ou sem acesso à conta GitHub.');const profile=await user.json();
   const loaded=await getContent();draft=loaded.json;revision=loaded.sha;
   $('githubUser').textContent=profile.login||'administrador';$('authBadge').textContent='Autorizado via GitHub';
   $('loginPanel').hidden=true;$('editorPanel').hidden=false;$('githubToken').value='';
   renderForm();selectTab('cultos');status('publishStatus','Informações carregadas. Você já pode editar e publicar.',false);
  }catch(e){token='';status('loginStatus',e.message||'Falha de autenticação.',true);}
  finally{busy=false;$('loginBtn').disabled=false;}
 }
 async function publish(){if(busy||!token||!draft)return;try{validate();}catch(e){status('publishStatus',e.message,true);return;}
  if(!window.confirm('Deseja publicar estas informações no aplicativo da igreja?'))return;
  busy=true;$('publishBtn').disabled=true;status('publishStatus','Enviando alterações ao GitHub…',false);
  try{
   draft.version=(Number(draft.version)||0)+1;draft.updatedAt=new Date().toISOString();
   const json=JSON.stringify(draft,null,2)+'\n';
   const body={message:'Atualizar avisos, cultos e informações da AD Vila Maria Augusta',content:encode64(json),sha:revision,branch:BRANCH};
   const response=await fetch(API,reqOptions('PUT',body));const res=await response.json().catch(()=>({}));
   if(!response.ok){if(response.status===409)throw new Error('Outro administrador alterou os dados. Recarregue para evitar sobrescrever informações.');throw new Error(res.message||'Não foi possível publicar (HTTP '+response.status+').');}
   revision=res.content&&res.content.sha||revision;
   status('publishStatus','✓ Alterações publicadas no GitHub! Os celulares receberão os novos dados ao conectar ou reabrir o aplicativo.',false);
  }catch(e){draft.version=Math.max(1,Number(draft.version)-1);status('publishStatus',e.message,true);}
  finally{busy=false;$('publishBtn').disabled=false;}
 }
 function init(){
  $('loginBtn').addEventListener('click',login);
  $('githubToken').addEventListener('keydown',e=>{if(e.key==='Enter')login();});
  $('logoutBtn').addEventListener('click',()=>{token='';revision='';draft=null;$('loginPanel').hidden=false;$('editorPanel').hidden=true;$('authBadge').textContent='Acesso restrito';status('loginStatus','Sessão encerrada.',false);});
  document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>selectTab(b.dataset.tab)));
  $('editorPanel').addEventListener('input',updateField);
  $('editorPanel').addEventListener('change',updateField);
  $('addNotice').addEventListener('click',()=>{draft.notices.unshift({id:'aviso-'+Date.now(),title:'',body:'',category:'Aviso',date:localDate(),active:true});renderNotices();selectTab('avisos');$('noticesEditor').querySelector('input')?.focus();});
  $('addEvent').addEventListener('click',()=>{draft.events.unshift({id:'evento-'+Date.now(),title:'',body:'',date:localDate(),time:'19:30',active:true});renderEvents();selectTab('eventos');$('eventsEditor').querySelector('input')?.focus();});
  $('editorPanel').addEventListener('click',e=>{const btn=e.target.closest('[data-delete]');if(!btn)return;if(!window.confirm('Excluir este registro do aplicativo? A exclusão só será efetivada ao publicar.'))return;const arr=btn.dataset.delete==='notice'?draft.notices:draft.events;arr.splice(Number(btn.dataset.i),1);btn.dataset.delete==='notice'?renderNotices():renderEvents();});
  $('publishBtn').addEventListener('click',publish);
  window.addEventListener('beforeunload',()=>{token='';});
 }
 init();
})();
