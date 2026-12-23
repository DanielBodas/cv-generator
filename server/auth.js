import {createHmac,createHash,timingSafeEqual} from 'node:crypto';
const COOKIE='__Host-cvlegacy';const same=(a,b)=>{const a1=Buffer.from(a),b1=Buffer.from(b);return a1.length===b1.length&&timingSafeEqual(a1,b1)};
export const hash=s=>createHash('sha256').update(s).digest('hex');
export function config(e=process.env){const {CV_GOOGLE_CLIENT_ID:clientId,CV_ALLOWED_EMAIL:owner,CV_ORIGIN:origin,CV_AUTH_SECRET:secret,CV_MONGODB_URI:uri,CV_DB_NAME:db,CV_PREVIEW_KEY_HASH:keyHash,VERCEL_ENV:target,VERCEL_GIT_COMMIT_REF:branch}=e;const preview=target==='preview'&&branch==='feature/cv-mongodb-history'&&/^[a-f0-9]{64}$/.test(keyHash||'');if(!owner||!origin||!secret||secret.length<32||!uri||db!=='cvstudio_data'||!['preview','production'].includes(target)||target==='preview'&&!preview||target==='production'&&!clientId)return null;try{const u=new URL(origin);if(u.origin!==origin||u.protocol!=='https:')return null;}catch{return null;}return {clientId,email:owner.toLowerCase(),origin,secret,uri,db,preview,keyHash};}
const mac=(p,c)=>createHmac('sha256',c.secret).update(p).digest('base64url');
export function token(c,now=Date.now(),session={}){const p=Buffer.from(JSON.stringify({email:c.email,exp:now+8*3600000,origin:c.origin,sessionId:session.sessionId,method:session.method})).toString('base64url');return p+'.'+mac(p,c);}
export function sessionInfo(c,req,now=Date.now()){const cookie=String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(COOKIE+'='));if(!cookie)return null;const [p,s,...rest]=cookie.slice(COOKIE.length+1).split('.');if(!p||!s||rest.length||!same(mac(p,c),s))return null;try{const j=JSON.parse(Buffer.from(p,'base64url').toString());if(j.email!==c.email||j.origin!==c.origin||!Number.isFinite(j.exp)||j.exp<=now)return null;if(!['code','google'].includes(j.method)||typeof j.sessionId!=='string'||!j.sessionId)return null;return {email:j.email,method:j.method,sessionId:j.sessionId};}catch{return null;}}
export const signedIn=(c,req,now=Date.now())=>!!sessionInfo(c,req,now);
export const previewCode=(c,code)=>!!c.preview&&typeof code==='string'&&code.length<200&&same(hash(code),c.keyHash);
export const cookie=t=>`${COOKIE}=${t}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${t?28800:0}`;
export const originOK=(c,req)=>req.headers.origin===c.origin;
export function headers(res){res.setHeader('Cache-Control','no-store, private');res.setHeader('Vary','Cookie');res.setHeader('X-Robots-Tag','noindex,nofollow');}
export function body(req){return typeof req.body==='string'?JSON.parse(req.body):req.body;}
