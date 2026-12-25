/** A candidate-facing filename, identical for Visual and ATS exports.
 * Only the person's displayed name is used, never a private profile label. */
function safeName(value){
    if(typeof value!=='string')return '';
    return Array.from(value.normalize('NFC')
        .replace(/[\p{Cc}\p{Cf}\p{Cs}<>:"/\\|?*]/gu,' ')
        .replace(/\s+/gu,' ').trim().replace(/^[. ]+|[. ]+$/g,''))
        .slice(0,90).join('').trim().replace(/[. ]+$/g,'');
}
export function pdfFilename(draft,document){
    const data=draft?.sectionsData;
    const name=safeName(data?.profile?.name)||safeName(data?.header?.name);
    const label=document==='letter'?'Cover Letter':document==='both'?'CV and Cover Letter':'CV';
    return (name?name+' - ':'')+label+'.pdf';
}
/** RFC 6266 compatible: a safe ASCII fallback and the exact UTF-8 name. */
export function pdfContentDisposition(draft,document){
    const name=pdfFilename(draft,document);
    const ascii=name.normalize('NFKD').replace(/\p{M}/gu,'').replace(/[^a-zA-Z0-9 ._'\-]/g,' ').replace(/\s+/g,' ').trim().replace(/^[-. ]+/,'');
    const encoded=encodeURIComponent(name).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
    return 'attachment; filename="'+ascii+'"; filename*=UTF-8\'\''+encoded;
}
