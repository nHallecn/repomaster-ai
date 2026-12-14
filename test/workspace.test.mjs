import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorkspace} from '../lib/workspace.mjs';
import {login,sessionValid,cookie} from '../lib/security.mjs';
import {demo} from '../core.mjs';
import vercel from '../api/workspace.js';

const env={APP_PASSWORD:'test-only-high-entropy-passphrase',OPENAI_API_KEY:'mock-only',GITHUB_TOKEN:'mock-only'};
const origin='https://repomaster.test';
const call=(handle,action,body={},session='',from=origin)=>handle(new Request(origin+'/api/workspace',{method:'POST',headers:{'content-type':'application/json',origin:from,...(session?{cookie:session}:{})},body:JSON.stringify({action,...body})}));
async function unlock(handle){const r=await call(handle,'login',{password:env.APP_PASSWORD});assert.equal(r.status,200);const set=r.headers.get('set-cookie');assert.match(set,/HttpOnly/);assert.match(set,/SameSite=Strict/);assert.match(set,/Secure/);return set.split(';')[0];}
test('Vercel entry point is a Web Standard function',()=>assert.equal(typeof vercel.fetch,'function'));
test('unconfigured host supports public demo only; credentials never returned',async()=>{
  let reads=0;const h=createWorkspace({env:{GITHUB_TOKEN:'not-shared',OPENAI_API_KEY:'not-shared'},importer:async()=>{reads++;return demo;}});
  const r=await call(h,'demo');assert.equal(r.status,200);const d=await r.json();assert.equal(d.project.name,demo.name);assert.equal(d.proof,null);assert.equal(d.aiEnabled,false);
  assert.equal((await call(h,'import',{repo:'a/b'})).status,401);assert.equal((await call(h,'login',{password:'anything'})).status,503);assert.equal(reads,0);
  const status=await h(new Request(origin+'/api/workspace'));assert.deepEqual(await status.json(),{authenticated:false,configured:false,aiEnabled:false});
});
test('session validates, expires, fails after password rotation, rejects tampering',()=>{
  const t=login(env.APP_PASSWORD,env,1000000);assert.ok(sessionValid(t,env,1000001));
  assert.equal(sessionValid(t,env,1000000+8*60*60*1000),false);
  assert.equal(sessionValid(t+'x',env,1000001),false);assert.equal(sessionValid(t,{...env,APP_PASSWORD:env.APP_PASSWORD+'x'},1000001),false);
  assert.match(cookie(null),/Max-Age=0/);
});
test('rejects unauthorized, cross-origin, malformed and oversized requests',async()=>{
  const h=createWorkspace({env});assert.equal((await call(h,'login',{password:'bad'})).status,401);
  assert.equal((await call(h,'login',{password:env.APP_PASSWORD},'','https://evil.test')).status,403);
  assert.equal((await h(new Request(origin+'/api/workspace',{method:'POST',headers:{origin,'content-type':'text/plain'},body:'{}'}))).status,415);
  assert.equal((await h(new Request(origin+'/api/workspace',{method:'POST',headers:{origin,'content-type':'application/json'},body:'{'}))).status,400);
  assert.equal((await call(h,'demo',{extra:'a'.repeat(1000001)})).status,413);
});
test('stateless import + context + tutor across separate instances, selected evidence only',async()=>{
  let imported=0,taught=0;
  const h=createWorkspace({env,importer:async(repo,opts)=>{imported++;assert.equal(repo,'a/b');assert.equal(opts.ref,'dev');assert.equal(opts.scope,'apps/api');assert.equal(opts.token,env.GITHUB_TOKEN);return demo;}});
  const session=await unlock(h);
  const r=await call(h,'import',{repo:'a/b',ref:'dev',scope:'apps/api'},session);assert.equal(r.status,200);const {project,proof}=await r.json();assert.equal(imported,1);
  const second=createWorkspace({env,teacher:async(p,options)=>{taught++;assert.equal(p.name,demo.name);assert.deepEqual(options.contextPaths,['app/page.tsx']);assert.equal(options.consent,true);return 'Explanation [app/page.tsx:L1]';}});
  const input={project,proof,mode:'walkthrough',focus:'app/page.tsx',question:'What does useState do?'};
  const preview=await call(second,'context',input,session);assert.equal(preview.status,200);const c=await preview.json();assert.ok(c.context.some(f=>f.path==='app/page.tsx'));
  assert.equal((await call(second,'tutor',{...input,contextPaths:['app/page.tsx']},session)).status,400);assert.equal(taught,0);
  assert.equal((await call(second,'tutor',{...input,consent:true,contextPaths:['not/imported.js']},session)).status,400);assert.equal(taught,0);
  const answer=await call(second,'tutor',{...input,consent:true,contextPaths:['app/page.tsx']},session);assert.equal(answer.status,200);assert.equal((await answer.json()).context.length,1);assert.equal(taught,1);
  const mutated=structuredClone(project);mutated.files[0].content+='\nchanged';assert.equal((await call(second,'context',{...input,project:mutated},session)).status,403);
  const other=await unlock(h);assert.equal((await call(second,'context',input,other)).status,403);
  const logout=await call(second,'logout',{},session);assert.match(logout.headers.get('set-cookie'),/Max-Age=0/);
});
