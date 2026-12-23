import {randomUUID} from 'node:crypto';
import {config,signedIn,originOK,headers,body} from '../server/auth.js';
import {db} from '../server/db.js';
import {validRevision,validDraft} from '../server/model.js';
import {profileId,workspaceFilter,versionStore,versionFilter,normalizeLetter,validLetter} from '../server/profiles.js';

export function createVersionsHandler({getConfig=config,getDb=db}={}){
    return async function handler(req,res){
        headers(res);const c=getConfig();
        if(!c)return res.status(503).json({error:'Espacio privado sin configurar'});
        if(!signedIn(c,req))return res.status(401).json({error:'Inicia sesión'});
        if(!['GET','POST'].includes(req.method))return res.status(405).json({error:'Método no permitido'});
        if(req.method==='POST'&&!originOK(c,req))return res.status(403).json({error:'Origen no autorizado'});
        const id=profileId(req.query?.profile);if(!id)return res.status(400).json({error:'Perfil no válido'});
        try{
            const database=await getDb(c),versions=versionStore(database,id),workspaces=database.collection('workspaces');
            const scope=versionFilter(c.email,id),filter=workspaceFilter(c.email,id);
            if(req.method==='GET'){
                const ws=await workspaces.findOne(filter,{projection:{_id:1}});
                if(!ws)return res.status(404).json({error:'No se encontró el perfil'});
                const list=await versions.find(scope,{projection:{_id:1,name:1,createdAt:1,revision:1,source:1}}).sort({createdAt:-1}).limit(500).toArray();
                return res.status(200).json({versions:list});
            }
            const b=body(req);if(!b||!validRevision(b.revision)||!['save','restore'].includes(b.action))return res.status(400).json({error:'Operación no válida'});
            const w=await workspaces.findOne({...filter,revision:b.revision});if(!w)return res.status(409).json({error:'Otra sesión ha guardado cambios'});
            const now=new Date().toISOString();
            const snapshot={...scope,createdAt:now,revision:w.revision,snapshot:w.draft,letterSnapshot:normalizeLetter(w.letter)};
            if(b.action==='save'){
                const name=typeof b.name==='string'?b.name.trim():'';
                if(!name||name.length>100)return res.status(400).json({error:'Indica un nombre válido'});
                const vid=randomUUID();await versions.insertOne({_id:vid,...snapshot,name,source:'manual'});
                return res.status(200).json({id:vid});
            }
            if(typeof b.id!=='string'||b.id.length>120)return res.status(400).json({error:'Versión no válida'});
            const v=await versions.findOne({_id:b.id,...scope});
            if(!v||!validDraft(v.snapshot))return res.status(404).json({error:'Versión no encontrada en este perfil'});
            await versions.insertOne({_id:randomUUID(),...snapshot,name:'Copia antes de restaurar',source:'restore-backup'});
            const letter=validLetter(v.letterSnapshot)?normalizeLetter(v.letterSnapshot):normalizeLetter(w.letter);
            const r=await workspaces.updateOne({...filter,revision:b.revision},{$set:{draft:v.snapshot,letter,revision:b.revision+1,updatedAt:now}});
            if(!r.matchedCount)return res.status(409).json({error:'Otra sesión ha guardado cambios'});
            return res.status(200).json({draft:v.snapshot,letter,revision:b.revision+1,updatedAt:now});
        }catch{return res.status(503).json({error:'No se pudo acceder al historial'});}
    };
}
export default createVersionsHandler();
