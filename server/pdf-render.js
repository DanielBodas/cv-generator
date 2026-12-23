import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import {captureATSPage,makeATSNativePdf} from './ats-pdf.js';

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
        if(document==='letter')await page.evaluate(()=>window.CVDocuments.selectDocument('letter'));
        await page.evaluate(async()=>{
            await window.document.fonts.ready;
            await Promise.all([...window.document.querySelectorAll('.page-a4:not([hidden]) img')].map(img=>img.decode().catch(()=>{})));
            if(!window.CVDocuments.isLetter())window.fitDocumentSections?.();
        });
        if(document==='cv'&&draft.masterConfig.layout?.atsMode===true){
            const snapshot=await page.evaluate(captureATSPage);
            const native=await makeATSNativePdf(snapshot);
            if(native)return native;
        }
        const pdf=await page.pdf({format:'A4',preferCSSPageSize:true,printBackground:true,displayHeaderFooter:false,timeout:15000});
        return Buffer.from(pdf);
    }finally{
        try{await browser?.close();}finally{running=false;}
    }
}
