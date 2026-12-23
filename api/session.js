import { randomUUID } from 'node:crypto';
import { OAuth2Client } from 'google-auth-library';
import {config,sessionInfo,token,cookie,originOK,headers,body,previewCode} from '../server/auth.js';
import { db } from '../server/db.js';
import { accessEvent } from '../server/audit.js';
import {issueNonce,verifyNonce,clearNonce} from '../server/google-nonce.js';
import {reservePinAttempt} from '../server/pin-rate.js';

async function verifyGoogleToken(credential,clientId){const ticket=await new OAuth2Client(clientId).verifyIdToken({idToken:credential,audience:clientId});return ticket.getPayload();}

export function createSessionHandler({getConfig=config,getDb=db,verifyGoogle=verifyGoogleToken,reservePin=reservePinAttempt}={}) {
return async function handler(req,res) {
  headers(res);
  const c=getConfig();
  const current=c?sessionInfo(c,req):null;
  if(req.method==='GET') {
    const googleEnabled=!!c?.clientId;
    const codeEnabled=!!c?.preview;
    let googleNonce=null;
    if(googleEnabled&&!current){const challenge=issueNonce(c);googleNonce=challenge.nonce;res.setHeader('Set-Cookie',challenge.cookie);}
    return res.status(200).json({enabled:!!c,method:googleEnabled?(codeEnabled?'both':'google'):'code',clientId:googleEnabled?c.clientId:null,googleNonce,environment:c?.environment||null,authenticated:!!current,identity:current?{method:current.method,verifiedEmail:current.method==='google'?current.email:null}:null});
  }
  if(!c) return res.status(503).json({error:'Acceso privado sin configurar'});
  if(!originOK(c,req)) return res.status(403).json({error:'Origen no autorizado'});
  if(req.method==='DELETE') {
    // Logging failure must not prevent a user from clearing an existing session.
    if(current) try {
      await (await getDb(c)).collection('access_logs').insertOne(accessEvent({owner:c.email,method:current.method,sessionId:current.sessionId,event:'logout',environment:c.environment,userAgent:req.headers['user-agent']}));
    } catch { /* clear cookie regardless */ }
    res.setHeader('Set-Cookie',[cookie(''),clearNonce()]);
    return res.status(200).json({ok:true});
  }
  if(req.method!=='POST') return res.status(405).json({error:'Método no permitido'});
  let allowed=false;
  let method=null,pinAttempt=null;
  try {
    const b=body(req);
    if(typeof b?.credential==='string'&&b.credential.length<10000&&c.clientId) {
      method='google';
      const p=await verifyGoogle(b.credential,c.clientId);
      allowed=!!p?.email_verified&&typeof p?.sub==='string'&&p.sub.length>0&&p.email?.toLowerCase()===c.email&&verifyNonce(c,req,p.nonce);
    } else if (typeof b?.code==='string'&&c.preview&&!b.credential) {
      method='code';
      try{pinAttempt=await reservePin(await getDb(c),c.email);}catch{return res.status(503).json({error:'No se pudo validar el acceso de desarrollo.'});}
      if(!pinAttempt.allowed)return res.status(429).json({error:'Demasiados intentos. Espera 15 minutos.'});
      allowed=previewCode(c,b.code);
    }

  } catch { /* Invalid credential. Never store it. */ }
  if(!allowed) return res.status(401).json({error:'Código o acceso no válido'});
  if(pinAttempt)try{await pinAttempt.clear();}catch{}
  const sessionId=randomUUID();
  try {
    await (await getDb(c)).collection('access_logs').insertOne(accessEvent({owner:c.email,method,sessionId,environment:c.environment,userAgent:req.headers['user-agent']}));
  } catch {return res.status(503).json({error:'No se pudo registrar el acceso. Inténtalo de nuevo.'});}
  res.setHeader('Set-Cookie',[cookie(token(c,Date.now(),{method,sessionId})),clearNonce()]);
  return res.status(200).json({ok:true,identity:{method,verifiedEmail:method==='google'?c.email:null}});
};
}
export default createSessionHandler();
