import test from 'node:test';
import assert from 'node:assert/strict';
import {memoryDb} from './memory-db.js';
import {config,token,hash} from '../server/auth.js';
import {createEvidenceHandler} from '../api/evidence.js';
import {normalizeEvidence} from '../server/evidence.js';
const entry={title:'Workshop',category:'Leadership',organization:'Demo',period:'2026',detail:'Facilitated a team discussion.',metrics:'1 event'};
test('evidence requires a bounded title, category and factual detail',()=>{
    assert.deepEqual(normalizeEvidence(entry),entry);
    assert.equal(normalizeEvidence({...entry,detail:''}),null);
    assert.equal(normalizeEvidence({...entry,title:'a'.repeat(141)}),null);
    assert.equal(normalizeEvidence({...entry,metrics:2}),null);
});
test('shared evidence is private, revision guarded, recoverable and independent of CV profiles',async()=>{
    const email='owner@example.test';
    const c=config({CV_ALLOWED_EMAIL:email,CV_ORIGIN:'https://preview.example.test',CV_AUTH_SECRET:'x'.repeat(48),CV_MONGODB_URI:'mongodb://invalid',CV_DB_NAME:'cvstudio_data',CV_PREVIEW_KEY_HASH:hash('example'),VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'feature/cv-profiles'});
    const foreignId='3fa85f64-5717-4562-b3fc-2c963f66afa6';
    const db=memoryDb({career_evidence:[{_id:'other@example.test:'+foreignId,owner:'other@example.test',evidenceId:foreignId,...entry,revision:1}],workspaces:[{_id:email,revision:5}]});
    const handler=createEvidenceHandler({getConfig:()=>c,getDb:async()=>db});
    const headers={origin:c.origin,cookie:'__Host-cvlegacy='+token(c,Date.now(),{method:'code',sessionId:'demo-session'})};
    async function call(method,body,query={},auth=headers){const res={code:0,data:null,setHeader(){},status(code){this.code=code;return this;},json(data){this.data=data;return this;}};await handler({method,headers:auth,body,query},res);return res;}
    assert.equal((await call('GET',null,{},{})).code,401);
    assert.deepEqual((await call('GET',null)).data.entries,[]);
    assert.equal((await call('POST',{action:'create',entry},{},{...headers,origin:'https://elsewhere.test'})).code,403);
    const created=await call('POST',{action:'create',entry,owner:'other@example.test'});
    assert.equal(created.code,201);const id=created.data.entry.id;
    assert.equal((await call('GET',null)).data.entries.length,1);
    assert.equal((await call('GET',null,{id:foreignId})).code,404);
    assert.equal((await call('POST',{action:'update',id:foreignId,revision:1,entry})).code,404);
    const changed={...entry,detail:'Updated workshop evidence.'};
    assert.equal((await call('POST',{action:'update',id,revision:1,entry:changed})).code,200);
    assert.equal((await call('POST',{action:'update',id,revision:1,entry})).code,409);
    const current=(await call('GET',null,{id})).data.entry;
    assert.equal(current.history[0].detail,entry.detail);assert.equal(current.detail,changed.detail);
    assert.equal((await call('POST',{action:'archive',id,revision:2})).code,200);
    assert.equal((await call('GET',null,{id})).data.entry.archived,true);
    assert.equal((await call('POST',{action:'unarchive',id,revision:3})).code,200);
    assert.equal((await call('GET',null,{id})).data.entry.archived,false);
    assert.equal((await call('DELETE',null,{id})).code,405);
    assert.deepEqual(db.data('workspaces'),[{_id:email,revision:5}]);
    for(let i=0;i<101;i++){
        const nextId='10000000-0000-4000-8000-'+String(i).padStart(12,'0');
        await db.collection('career_evidence').insertOne({_id:email+':'+nextId,owner:email,evidenceId:nextId,...entry,revision:1,archived:false});
    }
    const first=(await call('GET',null)).data;
    assert.equal(first.entries.length,100);assert.ok(first.next);
    const second=(await call('GET',null,{after:first.next})).data;
    assert.equal(second.entries.length,2);assert.equal(second.next,null);
    assert.equal(new Set([...first.entries,...second.entries].map(x=>x.id)).size,102);

});
