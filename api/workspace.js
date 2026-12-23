import {config,sessionInfo,originOK,headers,body} from '../server/auth.js';
import {db} from '../server/db.js';
import {validDraft,validRevision} from '../server/model.js';
import {ORIGINAL,profileId,workspaceFilter,metadata,validLetter,normalizeLetter,versionStore,versionFilter} from '../server/profiles.js';

// The first edit of each profile in a preview session has an immutable checkpoint.
export async function protectDevelopment(database,c,session,revision,id=ORIGINAL) {
    const original=await database.collection('workspaces').findOne({...workspaceFilter(c.email,id),revision},{projection:{draft:1,revision:1,letter:1}});
    if(!original)return false;
    const checkpoint=id===ORIGINAL?'dev-before:'+session.sessionId:'dev-before:'+id+':'+session.sessionId;
    try {
        await versionStore(database,id).updateOne({_id:checkpoint},{$setOnInsert:{...versionFilter(c.email,id),name:'Copia antes de editar en desarrollo',createdAt:new Date().toISOString(),revision:original.revision,snapshot:original.draft,letterSnapshot:normalizeLetter(original.letter),source:'dev-safety'}},{upsert:true});
    }catch(e){if(e.code!==11000)throw e;}
    return true;
}
export function createWorkspaceHandler({getConfig=config,getDb=db}={}) {
    return async function handler(req,res) {
        headers(res);const c=getConfig();
        if(!c)return res.status(503).json({error:'Espacio privado sin configurar'});
        const session=sessionInfo(c,req);if(!session)return res.status(401).json({error:'Inicia sesión'});
        if(!['GET','PUT'].includes(req.method))return res.status(405).json({error:'Método no permitido'});
        if(req.method==='PUT'&&!originOK(c,req))return res.status(403).json({error:'Origen no autorizado'});
        const id=profileId(req.query?.profile);
        if(!id)return res.status(400).json({error:'Perfil no válido'});
        let b;if(req.method==='PUT'){try{b=body(req);if(!validDraft(b?.draft)||!validRevision(b?.revision)||('letter' in b&&!validLetter(b.letter)))throw Error();}catch{return res.status(400).json({error:'CV o carta no válidos'});}}
        try{
            const database=await getDb(c),collection=database.collection('workspaces'),filter=workspaceFilter(c.email,id);
            if(req.method==='GET'){
                const doc=await collection.findOne(filter,{projection:{draft:1,revision:1,updatedAt:1,name:1,targetRole:1,company:1,letter:1,archived:1}});
                if(!doc)return res.status(404).json({error:'No se encontró el perfil'});
                return res.status(200).json({draft:doc.draft,revision:doc.revision,updatedAt:doc.updatedAt,profile:metadata(doc,id),letter:normalizeLetter(doc.letter)});
            }
            if(c.preview&&!await protectDevelopment(database,c,session,b.revision,id))return res.status(409).json({error:'Otra sesión ha guardado cambios'});
            const next=b.revision+1,updatedAt=new Date().toISOString();
            const updates={draft:b.draft,revision:next,updatedAt};
            // Existing clients and old history remain compatible and never overwrite a letter.
            if('letter' in b)updates.letter=normalizeLetter(b.letter);
            const r=await collection.updateOne({...filter,revision:b.revision},{$set:updates});
            if(r.matchedCount!==1)return res.status(409).json({error:'Otra sesión ha guardado cambios'});
            return res.status(200).json({revision:next,updatedAt});
        }catch{return res.status(503).json({error:'No se pudo guardar de forma segura en MongoDB'});}
    };
}
export default createWorkspaceHandler();
