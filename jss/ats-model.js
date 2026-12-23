/* Canonical, sequential ATS content. The visual fitting configuration never
   limits this view: every stored professional entry is represented as text. */
const text=value=>{
    if(value===null||value===undefined)return '';
    if(Array.isArray(value))return value.map(text).filter(Boolean).join('; ');
    if(typeof value==='object')return Object.entries(value).map(([key,v])=>text(v)?key+': '+text(v):'').filter(Boolean).join('; ');
    return String(value).trim();
};
const join=(values,separator=' | ')=>values.map(text).filter(Boolean).join(separator);
const unique=values=>[...new Set(values.map(text).filter(Boolean))];
const fieldLabel=key=>key.replace(/[_-]/g,' ').replace(/([a-z])([A-Z])/g,'$1 $2').replace(/^./,c=>c.toUpperCase());
const extras=(value,known)=>Object.entries(value||{}).filter(([key,v])=>!known.includes(key)&&!['photo','photo_fallback','icon','image'].includes(key)&&text(v)).map(([key,v])=>fieldLabel(key)+': '+text(v));
const rows=value=>Array.isArray(value)?value:[];

export const atsOrder=['profile','header','about','experience','education','methods-tools','executive-highlights','iniciatives','languages','references'];
export const atsNames={profile:'Professional Profile',header:'Contact Information',about:'Professional Summary',experience:'Professional Experience',education:'Education and Training','methods-tools':'Skills','executive-highlights':'Key Achievements',iniciatives:'Initiatives and Awards',languages:'Languages',references:'References'};

export function buildATS(data={}){
    const records=[];
    const add=(kind,value)=>{const t=text(value);if(t)records.push({kind,text:t});};
    const section=(id,work)=>{
        const start=records.length;work();
        if(records.length>start)records.splice(start,0,{kind:'section',text:atsNames[id]});
    };
    const profile=data.profile||{},header=data.header||{};
    // The alternate header is a legacy presentation of the same identity.
    // Prefer profile contact values and fall back to the header when missing.
    // Do not display two copies of the same name/contact.
    add('name',text(profile.name)||text(header.name));
    add('headline',unique([...rows(profile.roles),profile.headline,header.headline]).join(' | '));
    add('contact',join(['email','phone','location','linkedin','github','website'].map(k=>text(profile[k])||text(header[k]))));
    const profileExtras=unique([...extras(profile,['name','roles','headline','email','phone','location','linkedin','github','website']),...extras(header,['name','roles','headline','email','phone','location','linkedin','github','website'])]);
    // Preserve unique legacy role text as well, without duplicating identity.
    const extraRoles=rows(header.roles).map(text).filter(t=>t&&!unique([...rows(profile.roles),profile.headline,header.headline]).includes(t));
    if(extraRoles.length)add('headline',extraRoles.join(' | '));
    for(const entry of profileExtras)add('paragraph',entry);
    section('about',()=>{
        add('paragraph',data.about?.description);
        extras(data.about,['description']).forEach(v=>add('paragraph',v));
    });
    section('experience',()=>{
        rows(data.experience?.experience).forEach(item=>{
            if(typeof item!=='object'||!item){add('paragraph',item);return;}
            add('entry',join([item.role,item.company,item.dates]));
            add('paragraph',item.description);
            if(text(item.tags))add('keywords','Skills: '+text(item.tags));
            extras(item,['role','company','dates','description','tags']).forEach(v=>add('paragraph',v));
        });
        extras(data.experience,['experience']).forEach(v=>add('paragraph',v));
    });
    section('education',()=>{
        rows(data.education?.education).forEach(item=>{
            if(typeof item!=='object'||!item){add('paragraph',item);return;}
            add('entry',join([item.degree,item.school,item.year]));
            add('paragraph',item.description);
            if(text(item.tags))add('keywords','Topics: '+text(item.tags));
            extras(item,['degree','school','year','description','tags']).forEach(v=>add('paragraph',v));
        });
        extras(data.education,['education']).forEach(v=>add('paragraph',v));
    });
    section('methods-tools',()=>{
        rows(data['methods-tools']?.skills).forEach(item=>{
            if(typeof item!=='object'||!item){add('paragraph',item);return;}
            add('paragraph',join([item.category,item.items],': '));
            extras(item,['category','items']).forEach(v=>add('paragraph',v));
        });
        extras(data['methods-tools'],['skills']).forEach(v=>add('paragraph',v));
    });
    section('executive-highlights',()=>{
        rows(data['executive-highlights']?.highlights).forEach(item=>{
            if(typeof item!=='object'||!item){add('paragraph',item);return;}
            add('paragraph',join([item.label,item.text],': '));
            extras(item,['label','text']).forEach(v=>add('paragraph',v));
        });
        extras(data['executive-highlights'],['highlights']).forEach(v=>add('paragraph',v));
    });
    section('iniciatives',()=>{
        rows(data.iniciatives?.initiatives).forEach(item=>{
            if(typeof item!=='object'||!item){add('paragraph',item);return;}
            add('entry',join([item.role,item.organization]));
            extras(item,['role','organization']).forEach(v=>add('paragraph',v));
        });
        extras(data.iniciatives,['initiatives']).forEach(v=>add('paragraph',v));
    });
    section('languages',()=>{
        const languages=rows(data.languages?.languages).map(item=>typeof item==='object'&&item?join([item.name,text(item.code)||text(item.pct===undefined?'':item.pct+'%'),...extras(item,['name','code','pct'])],': '):text(item));
        add('paragraph',languages.filter(Boolean).join('; '));
        extras(data.languages,['languages']).forEach(v=>add('paragraph',v));
    });
    section('references',()=>{
        add('paragraph',data.references?.text);
        extras(data.references,['text']).forEach(v=>add('paragraph',v));
    });
    // Future section keys are never silently dropped from the export.
    for(const [id,value] of Object.entries(data))if(!atsOrder.includes(id)){
        const content=text(value);if(content){add('section',fieldLabel(id));add('paragraph',content);}
    }
    return records;
}
export function atsText(data){return buildATS(data).map(row=>row.text).join('\n');}
