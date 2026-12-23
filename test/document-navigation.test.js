import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
test('the document selector is separate from the editing dock and its controls have stable order',()=>{
    const selector=html.slice(html.indexOf('id="cv-document-switch"'),html.indexOf('class="cv-app-actions"'));
    const dock=html.slice(html.indexOf('id="cv-tools" class="floating-actions-menu'),html.indexOf('function handleScriptError'));
    assert.match(selector,/id="cv-switch-cv"[^>]+aria-pressed="true"/);
    assert.match(selector,/id="cv-switch-letter"[^>]+aria-pressed="false"/);
    assert.doesNotMatch(dock,/id="btn-letter"|id="cv-switch-letter"/);
    assert.ok(dock.indexOf('id="btn-general-settings"')<dock.indexOf('id="btn-structure"'));
    assert.ok(dock.indexOf('id="btn-structure"')<dock.indexOf('id="btn-content"'));
});
