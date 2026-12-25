/** A candidate-facing filename, identical for Visual and ATS exports.
 * Only the person's displayed name is used, never a private profile label. */
function safeName(value,maxBytes=100){
    if(typeof value!=='string')return '';
    const clean=value.normalize('NFC')
        .replace(/[\p{Cc}\p{Cf}\p{Cs}<>:"/\\|?*]/gu,' ')
        .replace(/\s+/gu,' ').trim().replace(/^[. ]+|[. ]+$/g,'');
    const encoder=new TextEncoder();let result='',bytes=0;
    for(const char of clean){
        const size=encoder.encode(char).length;if(bytes+size>maxBytes)break;
        result+=char;bytes+=size;
    }
    return result.trim().replace(/[. ]+$/g,'');
}
/** Local calendar date of the export, rather than a UTC day or internal revision. */
export function localExportDate(now=new Date()){
    return [String(now.getFullYear()).padStart(4,'0'),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
}
function dateSuffix(mode,date){
    if(mode!=='year'&&mode!=='full')return '';
    if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date))return '';
    const parsed=new Date(date+'T00:00:00Z');
    if(!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==date)return '';
    return mode==='year'?date.slice(0,4):date;
}
export function pdfFilename(draft,document,options={}){
    const data=draft?.sectionsData;
    const name=safeName(data?.profile?.name)||safeName(data?.header?.name);
    const label=document==='letter'?'Cover Letter':document==='both'?'CV and Cover Letter':'CV';
    const role=safeName(options?.targetRole,80);
    const date=dateSuffix(options?.dateMode,options?.date);
    return [name,label,role,date].filter(Boolean).join(' - ')+'.pdf';
}
/** RFC 6266 compatible: a safe ASCII fallback and the exact UTF-8 name. */
export function pdfContentDisposition(draft,document,options){
    const name=pdfFilename(draft,document,options);
    const ascii=name.normalize('NFKD').replace(/\p{M}/gu,'').replace(/[^a-zA-Z0-9 ._'\-]/g,' ').replace(/\s+/g,' ').trim().replace(/^[-. ]+/,'');
    const encoded=encodeURIComponent(name).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
    return 'attachment; filename="'+ascii+'"; filename*=UTF-8\'\''+encoded;
}
