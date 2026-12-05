const crypto=require('crypto');
const fs=require('fs');
const path=require('path');
function json(res,code,obj){res.setHeader('Cache-Control','no-store, max-age=0');return res.status(code).json(obj);}
function authorized(req){
 const h=String(req.headers.authorization||'');if(!h.startsWith('Basic '))return false;
 let auth='';try{auth=Buffer.from(h.slice(6),'base64').toString('utf8');}catch(e){return false;}
 if(!auth.startsWith('admin:'))return false;
 const hash=crypto.createHash('sha256').update(auth.slice(6),'utf8').digest();
 const configured=process.env.VMA_ADMIN_PASSWORD_HASH||'';
 if(!/^[a-f0-9]{64}$/i.test(configured))return false;
 return crypto.timingSafeEqual(hash,Buffer.from(configured,'hex'));
}
module.exports=async function handler(req,res){
 if(req.method!=='GET')return json(res,405,{error:'Publicação pelo GitHub: envie a solicitação no painel do computador.'});
 if(!authorized(req))return json(res,401,{error:'Senha de administrador incorreta'});
 let data;
 try{const origin=(req.headers['x-forwarded-host']||req.headers.host||'');const proto='https:';
  const base=proto+'//'+origin;
  const r=await fetch(base+'/api/site?t='+Date.now(),{headers:{'Accept':'application/json'},cache:'no-store',signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw Error('Falha de leitura');data=await r.json();
 }catch(e){try{data=JSON.parse(fs.readFileSync(path.join(process.cwd(),'data/site.json'),'utf8'));}catch(_){return json(res,503,{error:'Não foi possível carregar a programação'});}}
 return json(res,200,{data, writable:true, publishMode:'github-confirmacao',
  authorizedGitHubLogin:'dp2comunicacoes-hub'});
};