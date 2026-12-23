import test from 'node:test';
import assert from 'node:assert/strict';
import {memoryDb} from './memory-db.js';
import {config,token,hash} from '../server/auth.js';
import {createProfilesHandler} from '../api/profiles.js';
import {createWorkspaceHandler} from '../api/workspace.js';
import {createVersionsHandler} from '../api/versions.js';

test('profile copies, letters and history are independent; original and rollback stay safe',async()=>{
    const email='owner@example.test';
    const c=config({CV_ALLOWED_EMAIL:email,CV_ORIGIN:'https://preview.example.test',CV_AUTH_SECRET:'x'.repeat(48),CV_MONGODB_URI:'mongodb://invalid',CV_DB_NAME:'cvstudio_data',CV_PREVIEW_KEY_HASH:hash('example'),VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'feature/cv-profiles'});
    const draft={masterConfig:{theme:{},layout:{gridAreas:['main']},sections:[{id:'experience'}]},sectionsData:{experience:{experience:[{role:'Demo Original'}]}}};
    const db=memoryDb({workspaces:[{_id:email,revision:1,draft}],versions:[{_id:'legacy',owner:email,name:'Original',snapshot:draft,revision:1}]});
    const options={getConfig:()=>c,getDb:async()=>db};
    const workspace=createWorkspaceHandler(options),profiles=createProfilesHandler(options),versions=createVersionsHandler(options);
    const headers={origin:c.origin,cookie:'__Host-cvlegacy='+token(c,Date.now(),{method:'code',sessionId:'demo-session'})};
    async function call(handler,method,body,profile,auth=headers){const res={code:0,data:null,setHeader(){},status(code){this.code=code;return this;},json(data){this.data=data;return this;}};await handler({method,headers:auth,body,query:{profile}},res);return res;}
    assert.equal((await call(profiles,'GET',null)).data.profiles[0].name,'CV original');
    assert.equal(db.data('workspaces').length,1);
    const created=await call(profiles,'POST',{action:'create',profileId:'original',revision:1,name:'Digital',targetRole:'Product Owner',company:'DemoCorp'});
    assert.equal(created.code,201);const id=created.data.profile.id;
    const variant=await call(workspace,'GET',null,id);assert.deepEqual(variant.data.draft,draft);assert.equal(variant.data.letter.company,'DemoCorp');
    const changed=structuredClone(draft);changed.sectionsData.experience.experience[0].role='Digital Variant';
    const changedLetter={body:'Independent letter',company:'DemoCorp'};
    const saved=await call(workspace,'PUT',{revision:1,draft:changed,letter:changedLetter},id);assert.equal(saved.code,200);
    assert.deepEqual((await call(workspace,'GET',null,'original')).data.draft,draft);
    assert.equal((await call(workspace,'GET',null,'original')).data.letter.body,'');
    assert.equal(db.data('versions').length,1); // old production must never see variant snapshots
    assert.equal(db.data('profile_versions').length,1);
    const history=await call(versions,'POST',{action:'save',revision:2,name:'Digital saved'},id);
    assert.equal(history.code,200);
    assert.equal((await call(versions,'POST',{action:'restore',revision:1,id:history.data.id},'original')).code,404);
    assert.equal((await call(versions,'POST',{action:'restore',revision:2,id:'legacy'},id)).code,404);
    assert.equal((await call(workspace,'PUT',{revision:1,draft:changed,letter:changedLetter},id)).code,409);
    assert.equal((await call(workspace,'PUT',{revision:2,draft:changed,letter:{body:'Later edit'}},id)).code,200);
    const restored=await call(versions,'POST',{action:'restore',revision:3,id:history.data.id},id);
    assert.equal(restored.code,200);assert.equal(restored.data.letter.body,'Independent letter');
    assert.equal((await call(profiles,'POST',{action:'archive',profileId:'original',revision:1})).code,400);
    assert.equal((await call(profiles,'POST',{action:'archive',profileId:id,revision:4})).code,200);
    assert.equal((await call(workspace,'GET',null,id)).code,404);
    assert.equal((await call(profiles,'POST',{action:'unarchive',profileId:id,revision:5})).code,200);
    assert.equal((await call(workspace,'GET',null,id)).data.letter.body,'Independent letter');
    assert.equal((await call(profiles,'GET',null,undefined,{})).code,401);
    assert.equal((await call(workspace,'GET',null,'__proto__')).code,400);
});
