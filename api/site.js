const fs=require('fs');
const path=require('path');
const SRC='https://raw.githubusercontent.com/dp2comunicacoes-hub/grupo-louvor-vma/ad-vma-igreja/data/site.json';
function valid(x){return x&&typeof x==='object'&&x.church&&Array.isArray(x.services)&&Array.isArray(x.notices)&&Array.isArray(x.events)&&Number.isInteger(Number(x.version));}
function newer(x,y){return !y||Number(x.version)>Number(y.version)||(Number(x.version)===Number(y.version)&&String(x.updatedAt||'')>String(y.updatedAt||''));}
module.exports=async function handler(req,res){
 res.setHeader('Cache-Control','no-store, max-age=0');res.setHeader('Content-Type','application/json; charset=utf-8');
 if(req.method!=='GET')return res.status(405).json({error:'Método não permitido'});
 // A publicação mais recente já faz parte desta compilação. Não retroceda para um JSON antigo em cache no GitHub.
 let best;
 try{const local=JSON.parse(fs.readFileSync(path.join(process.cwd(),'data/site.json'),'utf8'));if(valid(local))best=local;}catch(e){}
 try{
  const ctl=new AbortController();const tm=setTimeout(()=>ctl.abort(),7000);
  let r;try{r=await fetch(SRC+'?v='+Math.floor(Date.now()/15000),{cache:'no-store',headers:{Accept:'application/json'},signal:ctl.signal});}finally{clearTimeout(tm);}
  if(r.ok){const remote=await r.json();if(valid(remote)&&newer(remote,best))best=remote;}
 }catch(e){console.warn('Falha de leitura temporária na fonte pública');}
 const id=process.env.VMA_EDGE_CONFIG_ID,token=process.env.VMA_EDGE_READ_TOKEN;
 if(id&&token){try{
   const c=await fetch('https://edge-config.vercel.com/'+encodeURIComponent(id)+'/item/site',{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:AbortSignal.timeout(4000)});
   if(c.ok){const edge=await c.json();if(valid(edge)&&newer(edge,best))best=edge;}
  }catch(e){console.warn('Fallback de dados temporariamente indisponível');}}
 if(best)return res.status(200).json(best);
 return res.status(503).json({error:'Conteúdo indisponível. Tente novamente.'});
};