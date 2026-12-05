const fs=require('fs');
module.exports=async function handler(req,res){
 res.setHeader('Cache-Control','no-store, max-age=0');
 if(req.method!=='GET')return res.status(405).json({error:'Método não permitido'});
 const id=process.env.VMA_EDGE_CONFIG_ID,token=process.env.VMA_EDGE_READ_TOKEN;
 if(id&&token){
  try{
   const response=await fetch('https://edge-config.vercel.com/'+encodeURIComponent(id)+'/item/site',{
    headers:{Authorization:'Bearer '+token},cache:'no-store',signal:AbortSignal.timeout(7000)
   });
   if(response.ok){const payload=await response.json();
    if(payload&&Array.isArray(payload.services)&&payload.church&&Array.isArray(payload.notices))return res.status(200).json(payload);
   }
  }catch(err){console.error('Falha temporária na leitura das configurações',err.message);}
 }
 try{const fallback=JSON.parse(fs.readFileSync(require('path').join(process.cwd(),'data/site.json'),'utf-8'));return res.status(200).json(fallback);}catch(e){return res.status(503).json({error:'Informações indisponíveis'});}
};
