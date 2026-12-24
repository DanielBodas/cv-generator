import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('CV Studio has a standalone manifest with installable PNG icons',()=>{
    const manifest=JSON.parse(fs.readFileSync(new URL('../public/manifest.webmanifest',import.meta.url),'utf8'));
    assert.equal(manifest.display,'standalone');
    assert.equal(manifest.start_url,'/');
    assert.equal(manifest.scope,'/');
    for(const size of [192,512]){
        const icon=manifest.icons.find(i=>i.sizes===size+'x'+size);
        assert.ok(icon);
        const png=fs.readFileSync(new URL('../public'+icon.src,import.meta.url));
        assert.equal(png.readUInt32BE(16),size);
        assert.equal(png.readUInt32BE(20),size);
    }
    const apple=fs.readFileSync(new URL('../public/icons/cv-180.png',import.meta.url));
    assert.equal(apple.readUInt32BE(16),180);
    assert.equal(apple.readUInt32BE(20),180);
});
test('install flow does not register service workers or cache private data',()=>{
    const source=fs.readFileSync(new URL('../jss/install.js',import.meta.url),'utf8');
    assert.doesNotMatch(source,/serviceWorker\.register|caches\.open|localStorage\.setItem|sessionStorage\.setItem/);
});

test('the project has conventional root favicon formats and a consistent app icon',()=>{
    const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
    assert.match(html,/rel="icon" href="\/favicon.ico"/);
    assert.match(html,/rel="icon" type="image\/png" sizes="32x32" href="\/favicon.png"/);
    const ico=fs.readFileSync(new URL('../public/favicon.ico',import.meta.url));
    assert.equal(ico.readUInt16LE(0),0);assert.equal(ico.readUInt16LE(2),1);
    const sizes=Array.from({length:ico.readUInt16LE(4)},(_,i)=>ico[6+i*16]||256);
    assert.ok([16,32,48,64].every(size=>sizes.includes(size)));
    const png=fs.readFileSync(new URL('../public/favicon.png',import.meta.url));
    assert.equal(png.readUInt32BE(16),32);assert.equal(png.readUInt32BE(20),32);
    assert.match(html,/class="cv-brand-mark"[^>]*><img src="\/favicon.svg"/);
});

test('installed iPhone gets adaptive extra top clearance, but Safari keeps ordinary safe-area spacing',()=>{
    const cloud=fs.readFileSync(new URL('../css/cloud.css',import.meta.url),'utf8');
    const header=fs.readFileSync(new URL('../css/document-switch.css',import.meta.url),'utf8');
    assert.match(cloud,/--cv-safe-top:env\(safe-area-inset-top,0px\);--cv-status-clearance:0px;--cv-header-top:calc\(var\(--cv-safe-top\) \+ var\(--cv-status-clearance\)\)/);
    assert.match(cloud,/@supports \(-webkit-touch-callout: none\) \{\s*@media \(display-mode: standalone\) and \(orientation: portrait\) and \(max-width:599px\) \{/);
    assert.match(cloud,/--cv-status-clearance:clamp\(4px,calc\(68px - max\(44px,var\(--cv-safe-top\)\)\),24px\)/);
    assert.match(header,/padding:var\(--cv-header-top\)[^;]+;height:calc\(48px \+ var\(--cv-header-top\)\)/);
});
