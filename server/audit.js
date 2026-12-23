import {randomUUID} from 'node:crypto';

// Keep only basic device categories, not full user-agent strings, IPs or credentials.
export function deviceCategory(agent = '') {
  const ua = String(agent).slice(0, 1000);
  const os = /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Macintosh|Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Desconocido';
  const browser = /Edg(?:e|A|iOS)?\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /Firefox\/|FxiOS\//.test(ua) ? 'Firefox' : /Chrome\/|CriOS\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Desconocido';
  return {os, browser};
}
export function accessEvent({owner,method,sessionId,event='login',environment='unknown',userAgent='',now=new Date()}) {
  if (!['code','google','legacy'].includes(method) || !['login','logout'].includes(event)) throw new Error('Invalid audit event');
  return {_id:randomUUID(), owner, sessionId, event, method, environment:['production','preview'].includes(environment)?environment:'unknown', verifiedEmail:method==='google'?owner:null, timestamp:now.toISOString(), device:deviceCategory(userAgent)};
}
