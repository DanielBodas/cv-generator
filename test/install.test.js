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
