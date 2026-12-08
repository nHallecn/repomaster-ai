import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {importRepo,analyze,demo,tutor} from './core.mjs';
const port=Number(process.env.PORT||3030), projects=new Map();
const assets={'/':['index.html','text/html; charset=utf-8'],'/app.js':['app.js','text/javascript; charset=utf-8'],'/style.css':['style.css','text/css; charset=utf-8']};
function send(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));}
async function body(req){let s='';for await(const c of req){s+=c;if(s.length>16000)throw Error('Request too large.');}return JSON.parse(s||'{}');}
function save(project){const id=randomUUID();if(projects.size>=8)projects.delete(projects.keys().next().value);projects.set(id,project);return {id,project,analysis:analyze(project),aiEnabled:!!process.env.OPENAI_API_KEY};}
const server=http.createServer(async(req,res)=>{res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Cache-Control','no-store');try{
  if(![`127.0.0.1:${port}`,`localhost:${port}`].includes(req.headers.host))return send(res,403,{error:'Local host required.'});
  if(req.method==='GET'&&assets[req.url]){const [file,type]=assets[req.url];res.writeHead(200,{'Content-Type':type});return res.end(await readFile(new URL(`./public/${file}`,import.meta.url)));}
  if(req.method!=='POST')return send(res,404,{error:'Not found'});
  if(req.headers.origin!==`http://${req.headers.host}`||!req.headers['content-type']?.startsWith('application/json'))return send(res,403,{error:'Same-origin JSON requests only.'});
  const data=await body(req);
  if(req.url==='/api/demo')return send(res,200,save(demo));
  if(req.url==='/api/import')return send(res,200,save(await importRepo(data.repo)));
  if(req.url==='/api/tutor'){const project=projects.get(data.id);if(!project)return send(res,404,{error:'Import a project again.'});return send(res,200,{output:await tutor(project,data)});}
  return send(res,404,{error:'Not found'});
}catch(e){return send(res,400,{error:e instanceof Error?e.message:'Request failed.'});}});
server.listen(port,'127.0.0.1',()=>console.log(`RepoMaster AI: http://127.0.0.1:${port}`));
