const crypto=require('crypto');
const id=process.env.VMA_EDGE_CONFIG_ID;
function json(req,res,code,obj){res.setHeader('Cache-Control','no-store, max-age=0');return res.status(code).json(obj);}
function authorized(req){
 const h=String(req.headers.authorization||'');if(!h.startsWith('Basic '))return false;
 let auth='';try{auth=Buffer.from(h.substring(6),'base64').toString('utf8');}catch(e){return false;}
 if(!auth.startsWith('admin:'))return false;
 const digest=crypto.createHash('sha256').update(auth.substring(6),'utf8').digest('hex');
 const expected=process.env.VMA_ADMIN_PASSWORD_HASH||'';
 if(expected.length!==64||digest.length!==64)return false;
 return crypto.timingSafeEqual(Buffer.from(expected,'hex'),Buffer.from(digest,'hex'));
}
async function getSite(){
 const endpoint='https://edge-config.vercel.com/'+encodeURIComponent(id)+'/item/site';
 const r=await fetch(endpoint,{headers:{Authorization:'Bearer '+process.env.VMA_EDGE_READ_TOKEN},cache:'no-store',signal:AbortSignal.timeout(9000)});
 if(!r.ok)throw new Error('Armazenamento online indisponível');
 return await r.json();
}
function validate(o){
 if(!o||typeof o!=='object'||Array.isArray(o)||!o.church||!Array.isArray(o.services)||!Array.isArray(o.notices)||!Array.isArray(o.events))throw Error('Dados incorretos');
 if(o.services.length>25||o.notices.length>100||o.events.length>100)throw Error('Quantidade excedida');
 if(!o.services.every(s=>typeof s.title==='string'&&s.title.length<130&&Number.isInteger(+s.weekday)&&+s.weekday>=0&&+s.weekday<=6&&/^\d{2}:\d{2}$/.test(s.time)))throw Error('Confira os dias e horários dos cultos');
 if(!o.notices.every(n=>typeof n.title==='string'&&n.title.length<150&&typeof n.body==='string'&&n.body.length<6000))throw Error('Comunicado inválido');
 if(!o.events.every(e=>typeof e.title==='string'&&e.title.length<150&&typeof e.body==='string'&&e.body.length<6000))throw Error('Evento inválido');
 if(!/^\d{14}$/.test(String(o.church.pixKey||'').replace(/\D/g,'')))throw Error('Chave Pix precisa ter 14 dígitos');
 const size=Buffer.byteLength(JSON.stringify(o));if(size>90000)throw Error('Conteúdo muito grande');
}
module.exports=async function handler(req,res){
 if(!['GET','POST'].includes(req.method))return json(req,res,405,{error:'Método não permitido'});
 if(!authorized(req))return json(req,res,401,{error:'Senha de administrador incorreta'});
 if(!id||!process.env.VMA_EDGE_READ_TOKEN)return json(req,res,503,{error:'Armazenamento não configurado'});
 let current;try{current=await getSite();}catch(e){return json(req,res,503,{error:'Não foi possível carregar os dados online'});}
 if(req.method==='GET')return json(req,res,200,{data:current,writable:!!process.env.VMA_VERCEL_API_TOKEN});
 const vercel=process.env.VMA_VERCEL_API_TOKEN;
 if(!vercel)return json(req,res,503,{error:'Falta ativar a publicação uma vez: adicione VMA_VERCEL_API_TOKEN no painel da Vercel (Environment Variables) e publique novamente. O token ficará apenas no servidor.'});
 const data=req.body?.data,revision=Number(req.body?.revision);
 if(!Number.isFinite(revision)||revision!==Number(current.version))return json(req,res,409,{error:'Os dados mudaram desde que você abriu o editor. Recarregue a página antes de salvar.'});
 try{validate(data);}catch(e){return json(req,res,400,{error:e.message});}
 const updated=JSON.parse(JSON.stringify(data));updated.version=Number(current.version)+1;updated.updatedAt=new Date().toISOString();
 try{
  const url='https://api.vercel.com/v1/edge-config/'+encodeURIComponent(id)+'/items?teamId='+encodeURIComponent(process.env.VMA_VERCEL_TEAM_ID||'');
  const response=await fetch(url,{method:'PATCH',headers:{'Authorization':'Bearer '+vercel,'Content-Type':'application/json'},body:JSON.stringify({items:[{operation:'upsert',key:'site',value:updated}]}),signal:AbortSignal.timeout(12000)});
  if(!response.ok){const reason=(await response.json().catch(()=>({}))).error;
   console.error('Falha ao salvar na Vercel',response.status,reason?.code||'');
   return json(req,res,502,{error:response.status===401||response.status===403?'A credencial da Vercel não permite editar o armazenamento. Confira as permissões do token.':'Falha ao publicar no armazenamento online ('+response.status+').'});
  }
  return json(req,res,200,{data:updated});
 }catch(e){console.error('Erro ao publicar',e.message);return json(req,res,502,{error:'Não foi possível publicar agora. Tente novamente.'});}
};
