import {randomUUID} from 'node:crypto';
import {config,sessionInfo,originOK,headers,body} from '../server/auth.js';
import {db} from '../server/db.js';
import {validRevision} from '../server/model.js';
import {normalizeEvidence,evidenceId,publicEvidence} from '../server/evidence.js';

export function createEvidenceHandler({getConfig=config,getDb=db}={}){
    return async function handler(req,res){
        headers(res);const c=getConfig();
        if(!c)return res.status(503).json({error:'Espacio privado sin configurar'});
        if(!sessionInfo(c,req))return res.status(401).json({error:'Inicia sesión'});
        if(!['GET','POST'].includes(req.method))return res.status(405).json({error:'Método no permitido'});
        if(req.method==='POST'&&!originOK(c,req))return res.status(403).json({error:'Origen no autorizado'});
        const owner=c.email;
        const filter=id=>({_id:owner+':'+id,owner,evidenceId:id});
        try{
            const col=(await getDb(c)).collection('career_evidence');
            if(req.method==='GET'){
                if(req.query?.id!==undefined){
                    const id=evidenceId(req.query.id);if(!id)return res.status(400).json({error:'Hito no válido'});
                    const doc=await col.findOne(filter(id));if(!doc)return res.status(404).json({error:'Hito no encontrado'});
                    return res.status(200).json({entry:publicEvidence(doc,{history:true})});
                }
                const after=req.query?.after===undefined?null:evidenceId(req.query.after);
                if(req.query?.after!==undefined&&!after)return res.status(400).json({error:'Página no válida'});
                const docs=await col.find({owner,...(after?{_id:{$gt:owner+':'+after}}:{})},{projection:{history:0}}).sort({_id:1}).limit(101).toArray();
                return res.status(200).json({entries:docs.slice(0,100).map(doc=>publicEvidence(doc)),next:docs.length>100?docs[99].evidenceId:null});
            }
            const value=body(req);
            if(!value||!['create','update','archive','unarchive'].includes(value.action))return res.status(400).json({error:'Operación no válida'});
            const now=new Date().toISOString();
            if(value.action==='create'){
                const entry=normalizeEvidence(value.entry);if(!entry)return res.status(400).json({error:'Completa título, categoría y detalle'});
                const id=randomUUID(),doc={...filter(id),...entry,revision:1,archived:false,createdAt:now,updatedAt:now,history:[]};
                await col.insertOne(doc);return res.status(201).json({entry:publicEvidence(doc)});
            }
            const id=evidenceId(value.id);if(!id||!validRevision(value.revision))return res.status(400).json({error:'Hito no válido'});
            const current=await col.findOne(filter(id));if(!current)return res.status(404).json({error:'Hito no encontrado'});
            if(current.revision!==value.revision)return res.status(409).json({error:'El hito ha cambiado en otra sesión. Vuelve a abrirlo.'});
            let changes;
            if(value.action==='update'){
                const next=normalizeEvidence(value.entry);if(!next||current.archived)return res.status(400).json({error:'No se puede editar este hito'});
                const history=[...(current.history||[]),{revision:current.revision,updatedAt:current.updatedAt,...normalizeEvidence(current)}];
                // Never silently prune the evidence; a full record may be archived and continued in a new one.
                if(history.length>100||JSON.stringify(history).length>600000)return res.status(409).json({error:'Historial completo. Archiva el hito y crea uno nuevo para conservarlo.'});
                changes={...next,history};
            }else changes={archived:value.action==='archive'};
            const next=await col.findOneAndUpdate({...filter(id),revision:value.revision},{$set:{...changes,updatedAt:now},$inc:{revision:1}},{returnDocument:'after'});
            if(!next)return res.status(409).json({error:'El hito ha cambiado en otra sesión'});
            return res.status(200).json({entry:publicEvidence(next)});
        }catch{return res.status(503).json({error:'No se pudo acceder al banco de hitos de forma segura'});}
    };
}
export default createEvidenceHandler();
