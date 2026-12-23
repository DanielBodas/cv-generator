import {config,sessionInfo,originOK,headers,body} from '../server/auth.js';
import {db} from '../server/db.js';
import {validDraft,validRevision} from '../server/model.js';

// A development session shares the real CV, but its first modification must
// have a durable immutable checkpoint. Concurrent requests use the same ID.
export async function protectDevelopment(database,c,session,revision) {
  const original=await database.collection('workspaces').findOne({_id:c.email,revision},{projection:{draft:1,revision:1}});
  if(!original)return false;
  try {
    await database.collection('versions').updateOne({_id:`dev-before:${session.sessionId}`},{$setOnInsert:{owner:c.email,name:'Copia antes de editar en desarrollo',createdAt:new Date().toISOString(),revision:original.revision,snapshot:original.draft,source:'dev-safety'}},{upsert:true});
  }catch(e){if(e.code!==11000)throw e;}
  return true;
}
export function createWorkspaceHandler({getConfig=config,getDb=db}={}) {
  return async function handler(req,res) {
    headers(res);const c=getConfig();
    if(!c)return res.status(503).json({error:'Espacio privado sin configurar'});
    const session=sessionInfo(c,req);
    if(!session)return res.status(401).json({error:'Inicia sesión'});
    if(req.method!=='GET'&&req.method!=='PUT')return res.status(405).json({error:'Método no permitido'});
    if(req.method==='PUT'&&!originOK(c,req))return res.status(403).json({error:'Origen no autorizado'});
    let b;if(req.method==='PUT'){try{b=body(req);if(!validDraft(b?.draft)||!validRevision(b?.revision))throw Error();}catch{return res.status(400).json({error:'CV no válido'});}}
    try {
      const database=await getDb(c),col=database.collection('workspaces');
      if(req.method==='GET'){const d=await col.findOne({_id:c.email},{projection:{draft:1,revision:1,updatedAt:1}});if(!d)return res.status(404).json({error:'No se encontró el CV migrado'});return res.status(200).json({draft:d.draft,revision:d.revision,updatedAt:d.updatedAt});}
      if(c.preview&&!await protectDevelopment(database,c,session,b.revision))return res.status(409).json({error:'Otra sesión ha guardado cambios'});
      const next=b.revision+1,updatedAt=new Date().toISOString();
      const r=await col.updateOne({_id:c.email,revision:b.revision},{$set:{draft:b.draft,revision:next,updatedAt}});
      if(r.matchedCount!==1)return res.status(409).json({error:'Otra sesión ha guardado cambios'});
      return res.status(200).json({revision:next,updatedAt});
    }catch{return res.status(503).json({error:'No se pudo guardar de forma segura en MongoDB'});}
  };
}
export default createWorkspaceHandler();
