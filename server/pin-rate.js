// A short development code is only enabled on the protected Vercel Preview.
// A shared, database-backed window prevents repeated guessing across instances.
const WINDOW=15*60*1000;
const MAX=5;
export function pinBucket(owner,now=Date.now()){const start=Math.floor(now/WINDOW)*WINDOW;return {_id:`${owner}:${start}`,expiresAt:new Date(start+WINDOW*2)};}
export async function reservePinAttempt(database,owner,now=Date.now()){
    const col=database.collection('pin_attempts');
    await col.createIndex({expiresAt:1},{expireAfterSeconds:0,name:'expire_pin_attempts'});
    const bucket=pinBucket(owner,now);
    let doc;
    try{doc=await col.findOneAndUpdate({_id:bucket._id},{$inc:{attempts:1},$setOnInsert:{expiresAt:bucket.expiresAt}},{upsert:true,returnDocument:'after'});}
    catch(e){if(e.code!==11000)throw e;doc=await col.findOneAndUpdate({_id:bucket._id},{$inc:{attempts:1}},{returnDocument:'after'});}
    return {allowed:!!doc&&doc.attempts<=MAX,clear:()=>col.deleteOne({_id:bucket._id})};
}
