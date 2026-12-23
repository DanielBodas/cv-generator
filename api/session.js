import { randomUUID } from 'node:crypto';
import { OAuth2Client } from 'google-auth-library';
import {config,sessionInfo,token,cookie,originOK,headers,body,previewCode} from '../server/auth.js';
import { db } from '../server/db.js';
import { accessEvent } from '../server/audit.js';

export function createSessionHandler({getConfig=config,getDb=db}={}) {
return async function handler(req,res) {
  headers(res);
  const c=getConfig();
  const current=c?sessionInfo(c,req):null;
  if(req.method==='GET') return res.status(200).json({enabled:!!c,method:c?.preview?'code':'google',clientId:c?.preview?null:c?.clientId||null,authenticated:!!current, identity:current?{method:current.method,verifiedEmail:current.method==='google'?current.email:null}:null});
  if(!c) return res.status(503).json({error:'Acceso privado sin configurar'});
  if(!originOK(c,req)) return res.status(403).json({error:'Origen no autorizado'});
  if(req.method==='DELETE') {
    // Logging failure must not prevent a user from clearing an existing session.
    if(current) try {
      await (await getDb(c)).collection('access_logs').insertOne(accessEvent({owner:c.email,method:current.method,sessionId:current.sessionId,event:'logout',userAgent:req.headers['user-agent']}));
    } catch { /* clear cookie regardless */ }
    res.setHeader('Set-Cookie',cookie(''));
    return res.status(200).json({ok:true});
  }
  if(req.method!=='POST') return res.status(405).json({error:'Método no permitido'});
  let allowed=false;
  const method=c.preview?'code':'google';
  try {
    const b=body(req);
    if(c.preview) allowed=previewCode(c,b?.code);
    else if(typeof b?.credential==='string'&&b.credential.length<10000) {
      const t=await new OAuth2Client(c.clientId).verifyIdToken({idToken:b.credential,audience:c.clientId});
      const p=t.getPayload();allowed=!!p?.email_verified&&p.email?.toLowerCase()===c.email;
    }
  } catch { /* Invalid credential. Never store it. */ }
  if(!allowed) return res.status(401).json({error:'Código o acceso no válido'});
  const sessionId=randomUUID();
  try {
    await (await getDb(c)).collection('access_logs').insertOne(accessEvent({owner:c.email,method,sessionId,userAgent:req.headers['user-agent']}));
  } catch {return res.status(503).json({error:'No se pudo registrar el acceso. Inténtalo de nuevo.'});}
  res.setHeader('Set-Cookie',cookie(token(c,Date.now(),{method,sessionId})));
  return res.status(200).json({ok:true,identity:{method,verifiedEmail:method==='google'?c.email:null}});
};
}
export default createSessionHandler();
