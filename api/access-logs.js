import {config,signedIn,headers} from '../server/auth.js';
import {db} from '../server/db.js';
export default async function handler(req,res) {
  headers(res);
  const c=config();
  if(!c||!signedIn(c,req))return res.status(401).json({error:'Inicia sesión'});
  if(req.method!=='GET')return res.status(405).json({error:'Método no permitido'});
  try {
    const logs=await (await db(c)).collection('access_logs').find({owner:c.email},{projection:{_id:0,event:1,method:1,environment:1,verifiedEmail:1,timestamp:1,device:1}}).sort({timestamp:-1}).limit(100).toArray();
    return res.status(200).json({logs});
  }catch{return res.status(503).json({error:'No se pudo cargar el registro de acceso'});}
}
