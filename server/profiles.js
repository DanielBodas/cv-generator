export const ORIGINAL = 'original';
export function profileId(value) {
    if(value===undefined||value===null||value===ORIGINAL)return ORIGINAL;
    return typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value)?value:null;
}
export function workspaceFilter(owner,id,{archived=false}={}) {
    if(id===ORIGINAL)return {_id:owner};
    return {_id:owner+':'+id,owner,profileId:id,...(archived?{}:{archived:{$ne:true}})};
}
export function metadata(doc,id=ORIGINAL) {
    return {id,name:doc.name||(id===ORIGINAL?'CV original':'CV personalizado'),
        targetRole:doc.targetRole||'',company:doc.company||'',revision:doc.revision,
        archived:doc.archived===true,updatedAt:doc.updatedAt||null};
}
export function validMetadata(value) {
    if(!value||typeof value.name!=='string'||!value.name.trim()||value.name.trim().length>80)return null;
    const targetRole=value.targetRole??'',company=value.company??'';
    if(typeof targetRole!=='string'||typeof company!=='string'||targetRole.length>120||company.length>120)return null;
    return {name:value.name.trim(),targetRole:targetRole.trim(),company:company.trim()};
}
const limits={recipient:160,company:160,role:160,date:30,subject:200,greeting:200,body:20000,closing:200,signature:160};
export function validLetter(value) {
    return value!==null&&typeof value==='object'&&!Array.isArray(value)&&
        Object.entries(value).every(([k,v])=>Object.hasOwn(limits,k)&&typeof v==='string'&&v.length<=limits[k]);
}
export function normalizeLetter(value={}) {
    return Object.fromEntries(Object.keys(limits).map(key=>[key,typeof value?.[key]==='string'?value[key].slice(0,limits[key]):'']));
}
export function versionStore(database,id){return database.collection(id===ORIGINAL?'versions':'profile_versions');}
export function versionFilter(owner,id){return id===ORIGINAL?{owner}:{owner,profileId:id};}
