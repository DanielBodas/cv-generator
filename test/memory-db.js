/** A small fake MongoDB for deterministic API tests; never connects to real Atlas. */
export function memoryDb(seed={}){
    const collections=new Map(Object.entries(seed).map(([k,v])=>[k,v.map(x=>structuredClone(x))]));
    const matches=(doc,filter)=>Object.entries(filter).every(([key,v])=>{
        if(v&&typeof v==='object'){
            if('$ne' in v)return doc[key]!==v.$ne;
            if('$gt' in v)return doc[key]>v.$gt;
            if('$exists' in v)return Object.hasOwn(doc,key)===v.$exists;
        }
        return doc[key]===v;
    });
    const data=name=>{if(!collections.has(name))collections.set(name,[]);return collections.get(name);};
    return {data,collection(name){const rows=data(name);return {
        async findOne(filter){return structuredClone(rows.find(d=>matches(d,filter))||null);},
        find(filter){let out=rows.filter(d=>matches(d,filter)).map(d=>structuredClone(d));return {sort(spec){const [key,dir]=Object.entries(spec||{})[0]||[];if(key)out.sort((a,b)=>(a[key]>b[key]?1:a[key]<b[key]?-1:0)*dir);return this;},limit(n){out=out.slice(0,n);return this;},async toArray(){return out;}};},
        async insertOne(doc){if(rows.some(d=>d._id===doc._id))throw Object.assign(Error('duplicate'),{code:11000});rows.push(structuredClone(doc));return {insertedId:doc._id};},
        async updateOne(filter,change,options={}){const doc=rows.find(d=>matches(d,filter));if(!doc){if(options.upsert){rows.push(structuredClone({_id:filter._id,...change.$setOnInsert}));}return {matchedCount:0};}Object.assign(doc,structuredClone(change.$set||{}));for(const [k,v] of Object.entries(change.$inc||{}))doc[k]=(doc[k]||0)+v;return {matchedCount:1};},
        async findOneAndUpdate(filter,change){const doc=rows.find(d=>matches(d,filter));if(!doc)return null;await this.updateOne(filter,change);return structuredClone(doc);}
    };}};
}
