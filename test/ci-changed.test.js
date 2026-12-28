import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync} from 'node:fs';
import {planChanges} from '../scripts/ci-changed.mjs';
const available=readdirSync(new URL('../test/',import.meta.url)).filter(file=>file.endsWith('.test.js'));
test('documentation-only pushes do not install dependencies or launch product tests',()=>{
    assert.equal(planChanges(['README.md','AGENTS.md'],available).mode,'skip');
});
test('isolated modifications select all mapped areas without running unrelated suites',()=>{
    const plan=planChanges(['jss/pdf-export.js','jss/install.js','README.md'],available);
    assert.equal(plan.mode,'focused');assert.deepEqual(plan.tests,['install.test.js','pdf-export.test.js','pdf.test.js']);
});
test('shared code, workflow files and unknown or missing paths fall back to the full test suite',()=>{
    for(const files of [null,['jss/cloud.js'],['package-lock.json'],['.github/workflows/ci-integration.yml'],['server/future-module.js'],['test/deleted.test.js']]){
        const plan=planChanges(files,available);assert.equal(plan.mode,'full');assert.deepEqual(plan.tests,[...available].sort());
    }
});
test('modified test files are run and incomplete mappings fail safely',()=>{
    assert.deepEqual(planChanges(['test/editor-ui.test.js'],available).tests,['editor-ui.test.js']);
    assert.equal(planChanges(['jss/pdf-export.js'],['pdf.test.js']).mode,'full');
});
