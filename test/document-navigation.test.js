import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
test('the document selector is separate from the editing dock and its controls have stable order',()=>{
    const selector=html.slice(html.indexOf('id="cv-document-switch"'),html.indexOf('class="cv-app-actions"'));
    const dock=html.slice(html.indexOf('id="cv-tools" role="navigation'),html.indexOf('id="cv-dock-toggle-left"'));
    assert.match(selector,/id="cv-switch-cv"[^>]+aria-pressed="true"/);
    assert.match(selector,/id="cv-switch-letter"[^>]+aria-pressed="false"/);
    assert.doesNotMatch(dock,/id="btn-letter"|id="cv-switch-letter"|id="btn-print"|id="btn-history"|id="btn-backups"/);
    assert.equal((dock.match(/class="dock-btn"/g)||[]).length,3);
    assert.match(html,/id="cv-dock-toggle"[^>]+aria-controls="cv-tools"/);
    assert.match(html,/id="cv-dock-toggle-left"[^>]+aria-controls="cv-tools"/);
    assert.doesNotMatch(html,/id="cv-zoom-(menu|in|out|value|tools)"|id="cv-cloud-status"/);
    assert.match(html,/id="cv-zoom-fit"/);
    assert.match(html,/id="btn-print"/);
    assert.ok(dock.indexOf('id="btn-general-settings"')<dock.indexOf('id="btn-structure"'));
    assert.ok(dock.indexOf('id="btn-structure"')<dock.indexOf('id="btn-content"'));
});

test('account integrates version history, archives and live save status without access activity',()=>{
    const cloud=fs.readFileSync(new URL('../jss/cloud.js',import.meta.url),'utf8');
    const account=cloud.slice(cloud.indexOf('function showAccount()'),cloud.indexOf("document.addEventListener('cv-refreshed'"));
    assert.match(account,/id="btn-history"/);
    assert.match(account,/id="btn-backups"/);
    assert.match(account,/id="cv-account-sync-text"/);
    assert.doesNotMatch(account,/access-logs|cv-access-list/);
});

test('the retractable dock maintains accessible state and does not reserve a hidden row',()=>{
    const app=fs.readFileSync(new URL('../jss/app.js',import.meta.url),'utf8');
    const css=fs.readFileSync(new URL('../css/document-switch.css',import.meta.url),'utf8');
    assert.match(app,/tools\.inert=hidden/);
    assert.match(app,/tools\.setAttribute\('aria-hidden',String\(hidden\)\)/);
    assert.match(css,/--cv-dock-size:38px/);
    assert.match(css,/width:var\(--cv-dock-span\);height:var\(--cv-dock-size\)/);
    assert.match(css,/\.cv-tools-hidden \.cv-tool-shell\{width:var\(--cv-dock-size\);right:[^;]+;/);
    assert.match(css,/transition:width var\(--cv-dock-duration\),right var\(--cv-dock-duration\);/);
    assert.match(css,/padding-inline:env\(safe-area-inset-left\) env\(safe-area-inset-right\);\s*padding-bottom:env\(safe-area-inset-bottom\)/);
    assert.match(css,/\.cv-tools-hidden\[data-dock-side=left\] \.cv-tool-shell\{right:calc\(100% - var\(--cv-dock-size\)/);
    assert.match(app,/leftToggle\.addEventListener\('click',\(\)=>retractDock\('left'\)\)/);
    assert.match(css,/prefers-reduced-motion:reduce[^\n]*\.cv-tool-shell[^\n]*transition:none!important/);
});
