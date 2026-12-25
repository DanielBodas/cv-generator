/* Visibility belongs to the profile's presentation config, not its stored
   professional facts. Exact array locations are resolved against signatures
   so a stale setting never accidentally hides a different record. */
const samePath=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
const prefix=(a,b)=>a.length<=b.length&&a.every((v,i)=>v===b[i]);
const key=path=>JSON.stringify(path);
function signature(value){
    const canonical=JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)
        ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
    if(canonical===undefined)return '';
    let a=2166136261,b=0x9e3779b9;
    for(let i=0;i<canonical.length;i++){const c=canonical.charCodeAt(i);a=Math.imul(a^c,16777619);b=Math.imul(b^c,1597334677);}
    return canonical.length+':'+(a>>>0).toString(36)+':'+(b>>>0).toString(36);
}
function getAt(data,path){
    let current=data;
    for(const part of path){
        if(!current||typeof current!=='object'||!Object.hasOwn(current,part))return undefined;
        current=current[part];
    }
    return current;
}
function makeEntry(data,path){
    if(!Array.isArray(path)||!path.length||typeof path.at(-1)!=='number')return null;
    const anchors=[];
    for(let i=0;i<path.length;i++)if(typeof path[i]==='number'){
        const value=getAt(data,path.slice(0,i+1));
        if(value===undefined)return null;anchors.push(signature(value));
    }
    return {path:[...path],anchors};
}
function resolveEntry(data,entry){
    if(!Array.isArray(entry?.path)||!Array.isArray(entry.anchors)||typeof entry.path.at(-1)!=='number')return null;
    let current=data,index=0;const path=[];
    for(const part of entry.path){
        if(!current||typeof current!=='object')return null;
        if(typeof part==='number'){
            if(!Array.isArray(current)||!Number.isInteger(part)||part<0)return null;
            const anchor=entry.anchors[index++];if(!anchor)return null;
            let resolved=part;
            if(signature(current[resolved])!==anchor){
                const matches=current.map((item,i)=>signature(item)===anchor?i:-1).filter(i=>i>=0);
                if(matches.length!==1)return null;resolved=matches[0];
            }
            path.push(resolved);current=current[resolved];
        }else{
            if(typeof part!=='string'||!Object.hasOwn(current,part))return null;
            path.push(part);current=current[part];
        }
    }
    return index===entry.anchors.length?path:null;
}
export function hiddenPaths(section,data){
    const raw=Array.isArray(section?.hiddenContent)?section.hiddenContent:[];
    const paths=raw.map(entry=>resolveEntry(data,entry)).filter(Boolean);
    return [...new Map(paths.map(path=>[key(path),path])).values()];
}
export function setHiddenPaths(section,data,paths){
    if(!section)return;
    const entries=[...new Map(paths.map(path=>[key(path),path])).values()].map(path=>makeEntry(data,path)).filter(Boolean);
    if(entries.length)section.hiddenContent=entries;else delete section.hiddenContent;
}
export function isContentHidden(section,data,path){return hiddenPaths(section,data).some(p=>samePath(p,path));}
export function toggleContent(section,data,path){
    const paths=hiddenPaths(section,data),visible=paths.some(p=>samePath(p,path));
    setHiddenPaths(section,data,visible?paths.filter(p=>!samePath(p,path)):[...paths,path]);return !visible;
}
export function pathsAfterArrayDelete(paths,arrayPath,index){
    return paths.flatMap(path=>{
        if(!prefix(arrayPath,path)||typeof path[arrayPath.length]!=='number')return [path];
        const position=path[arrayPath.length];if(position===index)return [];
        if(position<index)return [path];
        const next=[...path];next[arrayPath.length]--;return [next];
    });
}
export function visibleSectionData(section,data={}){
    const hidden=new Set(hiddenPaths(section,data).map(key));
    if(!hidden.size)return data;
    const walk=(value,path)=>{
        if(Array.isArray(value))return value.flatMap((item,i)=>hidden.has(key([...path,i]))?[]:[walk(item,[...path,i])]);
        if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,walk(v,[...path,k])]));
        return value;
    };
    return walk(data,[]);
}
const primaryArrays={experience:'experience',education:'education','executive-highlights':'highlights','methods-tools':'skills',iniciatives:'initiatives',languages:'languages'};
export function allSectionItemsHidden(section,data={}){
    const primary=primaryArrays[section?.id];
    return !!primary&&Array.isArray(data[primary])&&data[primary].length>0&&visibleSectionData(section,data)[primary].length===0;
}
export function visibleCVData(config,data={}){
    return Object.fromEntries(Object.entries(data).map(([id,value])=>[id,visibleSectionData(config?.sections?.find(s=>s.id===id),value)]));
}
if(typeof window!=='undefined')window.CVVisibility={hiddenPaths,setHiddenPaths,isContentHidden,toggleContent,pathsAfterArrayDelete,visibleSectionData,visibleCVData,allSectionItemsHidden};
