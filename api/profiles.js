import {randomUUID} from 'node:crypto';
import {config,sessionInfo,originOK,headers,body} from '../server/auth.js';
import {db} from '../server/db.js';
import {validDraft,validRevision} from '../server/model.js';
import {ORIGINAL,profileId,workspaceFilter,metadata,validMetadata,normalizeLetter} from '../server/profiles.js';

export function createProfilesHandler({getConfig=config,getDb=db}={}) {
    return async function handler(req,res) {
        headers(res);const c=getConfig();
        if(!c)return res.status(503).json({error:'Espacio privado sin configurar'});
        if(!sessionInfo(c,req))return res.status(401).json({error:'Inicia sesión'});
        if(!['GET','POST'].includes(req.method))return res.status(405).json({error:'Método no permitido'});
        if(req.method==='POST'&&!originOK(c,req))return res.status(403).json({error:'Origen no autorizado'});
        try {
            const collection=(await getDb(c)).collection('workspaces');
            if(req.method==='GET'){
                const projection={name:1,targetRole:1,company:1,revision:1,archived:1,updatedAt:1,profileId:1};
                const original=await collection.findOne({_id:c.email},{projection});
                if(!original)return res.status(404).json({error:'No se encontró el CV original'});
                const variants=await collection.find({owner:c.email,profileId:{$exists:true}},{projection}).sort({updatedAt:-1}).limit(200).toArray();
                return res.status(200).json({profiles:[metadata(original),...variants.filter(v=>profileId(v.profileId)&&v.profileId!==ORIGINAL).map(v=>metadata(v,v.profileId))]});
            }
            const value=body(req);
            if(!value||!['create','update','archive','unarchive'].includes(value.action)||!validRevision(value.revision))return res.status(400).json({error:'Operación no válida'});
            const id=profileId(value.profileId);if(!id)return res.status(400).json({error:'Perfil no válido'});
            if(value.action==='create'){
                const meta=validMetadata(value);if(!meta)return res.status(400).json({error:'Indica un nombre válido para el perfil'});
                const source=await collection.findOne({...workspaceFilter(c.email,id),revision:value.revision});
                if(!source||!validDraft(source.draft))return res.status(409).json({error:'El perfil de origen ha cambiado. Vuelve a abrirlo.'});
                const next=randomUUID(),now=new Date().toISOString();
                const doc={_id:c.email+':'+next,owner:c.email,profileId:next,...meta,archived:false,revision:1,
                    createdAt:now,updatedAt:now,draft:source.draft,letter:normalizeLetter({company:meta.company,role:meta.targetRole})};
                await collection.insertOne(doc);
                return res.status(201).json({profile:metadata(doc,next)});
            }
            if(id===ORIGINAL&&value.action!=='update')return res.status(400).json({error:'El CV original no se puede archivar'});
            const changes=value.action==='update'?validMetadata(value):{archived:value.action==='archive'};
            if(!changes)return res.status(400).json({error:'Indica un nombre válido'});
            const filter={...workspaceFilter(c.email,id,{archived:value.action==='unarchive'}),revision:value.revision};
            const next=await collection.findOneAndUpdate(filter,{$set:{...changes,updatedAt:new Date().toISOString()},$inc:{revision:1}},{returnDocument:'after'});
            if(!next)return res.status(409).json({error:'El perfil ha cambiado. Actualiza la lista.'});
            return res.status(200).json({profile:metadata(next,id)});
        }catch{return res.status(503).json({error:'No se pudo acceder a los perfiles de forma segura'});}
    };
}
export default createProfilesHandler();
