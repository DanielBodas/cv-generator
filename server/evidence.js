const limits={title:140,category:80,organization:160,period:80,detail:4000,metrics:600};
export function normalizeEvidence(input){
    if(!input||typeof input!=='object'||Array.isArray(input))return null;
    const value={};
    for(const [key,max] of Object.entries(limits)){
        const raw=input[key]??'';
        if(typeof raw!=='string'||raw.length>max)return null;
        value[key]=raw.trim();
    }
    return value.title&&value.category&&value.detail?value:null;
}
export function evidenceId(value){return typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)?value:null;}
export function publicEvidence(doc,{history=false}={}){
    const value=normalizeEvidence(doc);
    return {id:doc.evidenceId,...value,revision:doc.revision,archived:doc.archived===true,createdAt:doc.createdAt,updatedAt:doc.updatedAt,...(history?{history:doc.history||[]}:{})};
}
