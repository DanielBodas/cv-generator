import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import {atsRecordsForDraft,makeATSNativePdf} from './ats-pdf.js';
import {PDFDocument} from 'pdf-lib';

const root=fileURLToPath(new URL('../',import.meta.url));
const origin='https://cv-export.invalid';
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.woff2':'font/woff2'};
const csp="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
let running=false;
function localAsset(url){
    // No arbitrary filesystem or network access. The only paths served are the
    // renderer's source templates, styles, scripts, fonts and private photo.
    if(url.origin!==origin||url.pathname.includes('%')||url.pathname.includes('..'))return null;
    const pathname=url.pathname;
    if(pathname==='/'||pathname==='/index.html')return 'index.html';
    if(pathname==='/api/photo')return 'sections/profile/photo.svg';
    if(pathname==='/favicon.svg')return 'favicon.svg';
    if(/^\/fonts\/inter-(?:latin(?:-ext)?|cyrillic(?:-ext)?|greek(?:-ext)?|vietnamese)-wght-(?:normal|italic)\.woff2$/.test(pathname))return 'node_modules/@fontsource-variable/inter/files/'+path.basename(pathname);
    if(/^\/(?:css|jss|sections)\/[a-zA-Z0-9_/-]+\.(?:css|js|html|svg)$/.test(pathname)&&pathname!=='/sections/profile/photo.svg')return pathname.slice(1);
    return null;
}
export {localAsset};
export async function renderPdf({draft,letter,document}){
    if(running){const e=new Error('Ya se está preparando un PDF. Inténtalo en un momento.');e.code='BUSY';throw e;}
    running=true;let browser;
    try{
        const ats=document!=='letter'&&draft.masterConfig.layout?.atsMode===true;
        const records=ats?atsRecordsForDraft(draft):null;
        const auditATSPdf=ats?(await import('./ats-audit.js')).auditATSPdf:null;
        const nativeCV=ats?await makeATSNativePdf(records,{application:draft.masterConfig.layout.atsApplicationMode!==false,editorial:draft.masterConfig.layout.atsPresentation==='editorial'}):null;
        if(nativeCV)await auditATSPdf(nativeCV,records,{native:true});
        if(nativeCV&&document==='cv')return nativeCV;
        // No browser is needed for an ordinary ATS-only PDF; launch it only
        // for the original visual CV, cover letter or Unicode fallback.
        chromium.setGraphicsMode=false;
        const executablePath=await chromium.executablePath();
        // Chromium has no access to the application's credentials. Its requests
        // are fulfilled in memory below; DNS is blocked as a second boundary.
        const env={PATH:process.env.PATH||'/usr/bin:/bin',HOME:'/tmp',TMPDIR:'/tmp'};
        for(const key of ['LD_LIBRARY_PATH','FONTCONFIG_PATH','LANG','LC_ALL'])if(process.env[key])env[key]=process.env[key];
        browser=await puppeteer.launch({executablePath,headless:'shell',
            args:[...chromium.args.filter(a=>a!=='--disable-web-security'),'--host-resolver-rules=MAP * ~NOTFOUND','--disable-background-networking'],
            env,timeout:25000});
        const page=await browser.newPage();
        await page.setViewport({width:1280,height:1000,deviceScaleFactor:1});
        await page.setRequestInterception(true);
        page.on('request',async request=>{
            try{
                const url=new URL(request.url());
                if(url.origin!==origin||request.method()!=='GET'){await request.abort();return;}
                if(url.pathname==='/api/session'){
                    await request.respond({contentType:'application/json',body:JSON.stringify({authenticated:true,enabled:true,environment:'production',identity:{method:'code'}})});return;
                }
                if(url.pathname==='/api/workspace'){
                    await request.respond({contentType:'application/json',body:JSON.stringify({draft,letter,revision:1,profile:{id:'original',name:'Documento'}})});return;
                }
                const asset=localAsset(url);
                if(!asset){await request.abort();return;}
                const ext=path.extname(asset);
                let contents=await fs.readFile(path.join(root,asset));
                // Remove the inline script used solely for startup-error fallback.
                // All actual renderer modules are external and same-origin.
                if(asset==='index.html')contents=Buffer.from(contents.toString().replace(/<script>([\s\S]*?)<\/script>/gi,''));
                await request.respond({status:200,contentType:mime[ext],headers:{'Content-Security-Policy':csp,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'},body:contents});
            }catch{try{await request.abort();}catch{}}
        });
        await page.goto(origin+'/',{waitUntil:'domcontentloaded',timeout:15000});
        await page.waitForFunction(()=>window.CVCloud?.isAuthenticated()&&!document.body.classList.contains('cv-locked')&&!document.querySelector('#cv-page #loading-screen'),{timeout:18000});
        async function renderSelected(kind){
            if(kind==='cv'&&nativeCV)return nativeCV;
            // Explicitly hide the other page in the isolated renderer. This
            // also prevents overrides from print CSS exposing both documents.
            await page.evaluate(kind=>{
                if(kind==='letter')window.CVDocuments.showLetter();else window.CVDocuments.showCV();
                const cv=window.document.getElementById('cv-page'),letter=window.document.getElementById('cv-letter-page');
                const target=kind==='letter'?letter:cv,other=kind==='letter'?cv:letter;
                target.hidden=false;target.style.removeProperty('display');
                other.hidden=true;other.style.setProperty('display','none','important');
            },kind);
            await page.evaluate(async()=>{
                await window.document.fonts.ready;
                await Promise.all([...window.document.querySelectorAll('.page-a4:not([hidden]) img')].map(img=>img.decode().catch(()=>{})));
                if(!window.CVDocuments.isLetter())window.fitDocumentSections?.();
            });
            // A new section format must never produce a silently cropped PDF.
            // Test the same measured document directly before printing.
            if(kind==='cv'&&draft.masterConfig.layout?.atsMode!==true&&await page.evaluate(()=>
                window.CVDisplays&&window.CVConfig.sections.some(s=>!s.disabled&&window.CVDisplays.mode(s)!=='auto')&&window.cvVisualOverflow?.())){
                const error=new Error('Selected presentation exceeds A4');error.code='A4_OVERFLOW';throw error;
            }
            const bytes=Buffer.from(await page.pdf({format:'A4',preferCSSPageSize:true,printBackground:true,displayHeaderFooter:false,timeout:15000}));
            const pdf=await PDFDocument.load(bytes);
            // Each selected sheet is exactly one page. Never return another
            // document or an accidental blank page caused by print geometry.
            if(pdf.getPageCount()!==1)throw Error('Document page count');
            if(kind==='cv'&&ats)await auditATSPdf(bytes,records);
            return bytes;
        }
        if(document==='both'){
            const combined=await PDFDocument.create();
            for(const kind of ['cv','letter']){
                const part=await PDFDocument.load(await renderSelected(kind));
                const copied=await combined.copyPages(part,part.getPageIndices());
                copied.forEach(p=>combined.addPage(p));
            }
            combined.setTitle('Curriculum Vitae and Cover Letter');combined.setCreator('CV Studio');
            return Buffer.from(await combined.save({useObjectStreams:false}));
        }
        return await renderSelected(document);
    }finally{
        try{await browser?.close();}finally{running=false;}
    }
}
