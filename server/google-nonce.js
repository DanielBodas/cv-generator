import {createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
const COOKIE='__Host-cv-google-nonce';
const mac=(value,c)=>createHmac('sha256',c.secret).update('google-nonce:'+value).digest('base64url');
const same=(a,b)=>{if(typeof a!=='string'||typeof b!=='string')return false;const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);};
export const nonceCookie=(value,maxAge=300)=>`${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
export const clearNonce=()=>nonceCookie('',0);
export function issueNonce(c,now=Date.now()) {const nonce=randomBytes(24).toString('base64url');const p=Buffer.from(JSON.stringify({nonce,origin:c.origin,exp:now+300000})).toString('base64url');return {nonce,cookie:nonceCookie(`${p}.${mac(p,c)}`)};}
export function verifyNonce(c,req,nonce,now=Date.now()) {const value=String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(COOKIE+'='));if(!value)return false;const [p,s,...rest]=value.slice(COOKIE.length+1).split('.');if(rest.length||!p||!same(s,mac(p,c)))return false;try{const j=JSON.parse(Buffer.from(p,'base64url').toString());return j.origin===c.origin&&Number.isFinite(j.exp)&&j.exp>now&&same(j.nonce,nonce);}catch{return false;}}
