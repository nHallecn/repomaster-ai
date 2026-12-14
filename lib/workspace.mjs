import {importRepo,analyze,demo,tutor} from '../core.mjs';
import {retrieve} from './intelligence.mjs';
import {configured,login,sessionValid,stamp,verifyProject,cookie,readSession} from './security.mjs';

const MAX_BODY=1_000_000;
const json=(data,status=200,headers={})=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers}});
class RequestError extends Error{constructor(message,status=400){super(message);this.status=status;}}
async function readBody(req){
  if(!/^application\/json(?:;|$)/i.test(req.headers.get('content-type')||''))throw new RequestError('JSON requests only.',415);
  if(Number(req.headers.get('content-length'))>MAX_BODY)throw new RequestError('Request too large.',413);
  if(!req.body)throw new RequestError('Missing request body.');
  const reader=req.body.getReader();let size=0;const decoder=new TextDecoder();let text='';
  try {
    while(true){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>MAX_BODY){await reader.cancel();throw new RequestError('Request too large.',413);}text+=decoder.decode(value,{stream:true});}
    text+=decoder.decode();
    const body=JSON.parse(text);
    if(!body||typeof body!=='object'||Array.isArray(body))throw Error();
    return body;
  } catch(e){if(e instanceof RequestError)throw e;throw new RequestError('Invalid JSON.');}
}
function validateInput(data){
  for(const [key,max] of Object.entries({repo:350,ref:180,scope:240,mode:30,question:3000,answer:6000,focus:600,proof:256,password:512})){
    if(data[key]!==undefined&&(typeof data[key]!=='string'||data[key].length>max))throw new RequestError('Invalid '+key+'.');
  }
}
function validProject(project){
  if(!project||!Array.isArray(project.files)||project.files.length>48||project.files.length<1)return false;
  let n=0;
  return project.files.every(f=>f&&typeof f.path==='string'&&f.path.length<=600&&typeof f.content==='string'&&f.content.length<=42000&&(n+=f.content.length)<=240000);
}
function focusOptions(data,project){
  if(data.focus&&!project.files.some(f=>f.path===data.focus))throw new RequestError('Unknown selected file.');
  return {mode:data.mode||'ask',focus:data.focus||'',question:data.question||'',answer:data.answer||''};
}
export function createWorkspace({env=process.env,importer=importRepo,teacher=tutor}={}){
  return async function handle(request){
    const url=new URL(request.url);
    const secure=url.protocol==='https:';
    const session=readSession(request);
    const authenticated=sessionValid(session,env);
    if(request.method==='GET')return json({authenticated,configured:configured(env),aiEnabled:authenticated&&!!env.OPENAI_API_KEY});
    if(request.method!=='POST')return json({error:'Method not allowed.'},405,{Allow:'GET, POST'});
    if(request.headers.get('origin')!==url.origin)return json({error:'Same-origin requests only.'},403);
    // The public hosted demo never exposes server credentials or triggers upstream requests.
    if(!secure&&!['localhost','127.0.0.1','[::1]'].includes(url.hostname))return json({error:'HTTPS is required.'},403);
    try{
      const data=await readBody(request);validateInput(data);
      if(data.action==='login'){
        if(!configured(env))return json({error:'Set a server-side APP_PASSWORD of at least 24 characters to enable live imports and AI.'},503);
        const token=login(data.password,env);
        if(!token)return json({error:'Incorrect workspace password.'},401);
        return json({authenticated:true,aiEnabled:!!env.OPENAI_API_KEY},200,{'Set-Cookie':cookie(token,secure)});
      }
      if(data.action==='logout')return json({authenticated:false,aiEnabled:false},200,{'Set-Cookie':cookie('',secure)});
      if(data.action==='demo')return json({project:demo,analysis:analyze(demo),proof:authenticated?stamp(demo,session,env):null,aiEnabled:authenticated&&!!env.OPENAI_API_KEY});
      if(!authenticated)return json({error:'Unlock your workspace first.'},401);
      if(data.action==='import'){
        const project=await importer(data.repo,{ref:data.ref||'',scope:data.scope||'',token:env.GITHUB_TOKEN,signal:AbortSignal.timeout(40000)});
        if(!validProject(project))throw new RequestError('The source sample exceeds supported bounds.');
        return json({project,analysis:analyze(project),proof:stamp(project,session,env),aiEnabled:!!env.OPENAI_API_KEY});
      }
      if(data.action==='context'||data.action==='tutor'){
        const {project,proof}=data;
        if(!validProject(project)||!verifyProject(project,proof,session,env))throw new RequestError('Import the repository again; the sample is invalid or the session changed.',403);
        const options=focusOptions(data,project);
        const context=retrieve(project,options);
        if(data.action==='context')return json({context});
        if(data.consent!==true)throw new RequestError('Review and explicitly authorize the selected evidence first.');
        if(!env.OPENAI_API_KEY)throw new RequestError('Set OPENAI_API_KEY in the deployment environment to enable tutoring.',503);
        const allowed=new Set(context.map(f=>f.path));
        if(!Array.isArray(data.contextPaths)||!data.contextPaths.length||data.contextPaths.length>10||!data.contextPaths.every(p=>typeof p==='string'&&allowed.has(p)))throw new RequestError('Select evidence from the current preview.');
        const output=await teacher(project,{...options,consent:true,contextPaths:data.contextPaths},{key:env.OPENAI_API_KEY,model:env.OPENAI_MODEL});
        return json({output,context:context.filter(f=>data.contextPaths.includes(f.path)).map(({path,startLine,endLine,partial})=>({path,startLine,endLine,partial}))});
      }
      return json({error:'Unknown action.'},404);
    }catch(e){
      if(e instanceof RequestError)return json({error:e.message},e.status);
      // Do not reflect provider error bodies or credentials; only known sanitized messages.
      const message=e instanceof Error&&/^(Enter |Invalid |No readable|GitHub returned \d+\.|GitHub denied|AI provider returned \d+\.|The AI provider|Unknown tutoring|Review and authorize)/.test(e.message)?e.message:'The request could not be completed. Check your connection and try again.';
      return json({error:message},400);
    }
  };
}
export const handleWorkspace=createWorkspace();
