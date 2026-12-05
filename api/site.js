const fs=require('fs');
const path=require('path');
const SRC='https://raw.githubusercontent.com/dp2comunicacoes-hub/grupo-louvor-vma/ad-vma-igreja/data/site.json';
function valid(x){return x&&typeof x==='object'&&x.church&&Array.isArray(x.services)&&Array.isArray(x.notices)&&Array.isArray(x.events)&&Number.isInteger(Number(x.version));}
module.exports=async function handler(req,res){
 res.setHeader('Cache-Control','no-store, max-age=0');
 res.setHeader('Content-Type','application/json; charset=utf-8');
 if(req.method!=='GET')return res.status(405).json({error:'Método não permitido'});
 try{
  const ctl=new AbortController();const tm=setTimeout(()=>ctl.abort(),9000);
  let r;try{r=await fetch(SRC+'?v='+Math.floor(Date.now()/15000),{cache:'no-store',headers:{'Accept':'application/json'},signal:ctl.signal});}finally{clearTimeout(tm);}
  if(r.ok){const body=await r.json();if(valid(body))return res.status(200).json(body);}
  console.warn('GitHub indisponível ou resposta inválida',r.status);
 }catch(e){console.warn('Falha ao ler GitHub',String(e?.message||e).slice(0,130));}
 // Secondary fallback to last known public version, never an empty page.
 const id=process.env.VMA_EDGE_CONFIG_ID, token=process.env.VMA_EDGE_READ_TOKEN;
 if(id&&token){try{
  const c=await fetch('https://edge-config.vercel.com/'+encodeURIComponent(id)+'/item/site',{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:AbortSignal.timeout(5000)});
  if(c.ok){const o=await c.json();if(valid(o))return res.status(200).json(o);}
 }catch(e){console.warn('Falha ao ler dados de reserva');}}
 try{return res.status(200).json(JSON.parse(fs.readFileSync(path.join(process.cwd(),'data/site.json'),'utf8')));}
 catch(e){return res.status(503).json({error:'Conteúdo indisponível, tente novamente'});}
};