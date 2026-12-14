import test from 'node:test';
import assert from 'node:assert/strict';
import {inspect,retrieve} from '../lib/intelligence.mjs';
import {analyze,demo,importRepo,tutor} from '../core.mjs';

test('relative imports and Next route declarations link to sampled file lines',()=>{
 const a=inspect(demo);
 assert.deepEqual(a.edges.find(x=>x.from==='app/api/tasks/route.ts'),{from:'app/api/tasks/route.ts',to:'lib/db.ts',line:1});
 const r=a.routes[0];assert.equal(r.method,'GET');assert.equal(r.route,'/api/tasks');assert.equal(r.line,2);
 assert.ok(a.tours.every(t=>demo.files.some(f=>f.path===t.path)));
});
test('source relationships resolve TypeScript emitted JS paths without inventing omitted imports',()=>{
 const p={files:[{path:'src/main.ts',content:"import {foo} from './foo.js';\nimport x from './not-imported';\napp.get('/hello',handler);"}, {path:'src/foo.ts',content:'export const foo = 1;'}]};
 const a=inspect(p);assert.equal(a.edges.length,1);assert.equal(a.edges[0].to,'src/foo.ts');assert.equal(a.routes[0].route,'/hello');
});
test('retrieval prioritizes focus and its imports; context remains bounded and real line numbers',()=>{
 const p={files:[...demo.files,...Array.from({length:20},(_,i)=>({path:`lib/other${i}.js`,content:'unrelated text\n'.repeat(2500)}))]};
 const result=retrieve(p,{focus:'app/api/tasks/route.ts',question:'task findMany'});
 assert.equal(result[0].path,'app/api/tasks/route.ts');assert.ok(result.some(c=>c.path==='lib/db.ts'));
 assert.ok(result.length<=10);assert.ok(result.reduce((n,c)=>n+c.lines.length,0)<=32000);
 const match=result[0].lines.split('\n')[0];assert.match(match,/^1: import/);
});
test('generic language projects still receive learning steps and interview questions',()=>{
 const p={files:[{path:'src/Main.java',content:'class Main {}'}]};
 const a=analyze(p);assert.ok(a.stack.some(s=>s.name==='Java'));assert.ok(a.questions.length);assert.ok(a.architecture.tours.length);
});
test('AI provider receives only explicitly selected evidence',async()=>{
 let sent;
 const fetcher=async(url,options)=>{sent=JSON.parse(options.body);return {ok:true,json:async()=>({output:[{content:[{type:'output_text',text:'OK'}]}]})};};
 await tutor(demo,{mode:'walkthrough',focus:'app/page.tsx',consent:true,contextPaths:['app/page.tsx']},{key:'fake',fetcher});
 const data=JSON.parse(sent.input), evidence=JSON.parse(data.repositoryEvidence);
 assert.deepEqual(evidence.files.map(f=>f.path),['app/page.tsx']);assert.equal(sent.store,false);
});
test('scope and pinned ref, secret line alignment, stop on rate limit',async()=>{
 const calls=[];const tree=[{path:'src/api/a.js',sha:'a',mode:'100644',type:'blob',size:100},{path:'src/api/b.js',sha:'b',mode:'100644',type:'blob',size:2},{path:'src/other.js',sha:'c',mode:'100644',type:'blob',size:4}];
 const source='// demo\n-----BEGIN PRIVATE KEY-----\nexample\n-----END PRIVATE KEY-----\nconst next = 1;';
 const fetcher=async url=>{calls.push(url);let data;if(url.endsWith('/a/b'))data={default_branch:'main'};else if(url.endsWith('/commits/dev%2Ffeature'))data={sha:'pinned',commit:{tree:{sha:'tree'}}};else if(url.includes('/git/trees/'))data={tree};else if(url.endsWith('/blobs/a'))data={encoding:'base64',content:Buffer.from(source).toString('base64')};else if(url.endsWith('/blobs/b'))return {ok:false,status:429};else throw Error('unexpected');return {ok:true,json:async()=>data};};
 const project=await importRepo('a/b',{ref:'dev/feature',scope:'src/api',fetcher});
 assert.equal(project.sha,'pinned');assert.equal(project.scope,'src/api');assert.equal(project.files.length,1);assert.equal(project.stopped,true);
 assert.equal(project.files[0].content.split('\n').length,source.split('\n').length);
 assert.ok(!calls.some(x=>x.endsWith('/blobs/c')));
});
