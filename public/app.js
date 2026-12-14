const $=id=>document.getElementById(id);
const el=(tag,text='',cls='')=>{const node=document.createElement(tag);node.textContent=text;if(cls)node.className=cls;return node;};
const state={auth:false,configured:false,ai:false,current:null,focus:'',questionIndex:0,answer:'',progress:{tours:{},questions:{}},preview:null,epoch:0,contextRevision:0,pending:false,sessionRevision:0};
const text=(id,value)=>{$(id).textContent=value;};
const notice=(message)=>text('status',message);
async function api(action,body={}){
  const response=await fetch('/api/workspace',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...body}),cache:'no-store',credentials:'same-origin'});
  const data=await response.json();
  if(!response.ok)throw Error(data.error||'Request failed.');
  return data;
}
function tab(name){
  document.querySelectorAll('.panel').forEach(p=>p.hidden=p.id!==name);
  document.querySelectorAll('#nav button').forEach(b=>{const active=b.dataset.tab===name;b.classList.toggle('active',active);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
  if(name==='code')renderFiles();
}
document.querySelectorAll('#nav button').forEach(b=>b.addEventListener('click',()=>tab(b.dataset.tab)));
function updateAuth(data={}){
  state.auth=!!data.authenticated;state.ai=!!data.aiEnabled;
  if('configured' in data)state.configured=!!data.configured;
  $('lock').hidden=!state.auth;$('login-form').hidden=state.auth||!state.configured;$('import-form').hidden=!state.auth;
  text('connection',state.auth?(state.ai?'Workspace unlocked · AI ready':'Workspace unlocked · Offline mode'):(state.configured?'Workspace locked':'Public demo'));
  text('ai-note',state.ai?'Choose a mode, review the selected evidence, then authorize the AI request.':'AI is disabled until the owner workspace is unlocked and OPENAI_API_KEY is configured. Other learning tools still work.');
  $('preview').disabled=!state.ai;
}
async function refreshStatus(){
  try{const r=await fetch('/api/workspace',{cache:'no-store',credentials:'same-origin'});if(!r.ok)throw Error();const data=await r.json();updateAuth(data);notice(state.configured?'Live imports require the workspace password.':'Demo mode: configure APP_PASSWORD on the server to enable real GitHub imports.');}
  catch{notice('The workspace API is unavailable. Check your deployment configuration.');}
}
$('login-form').onsubmit=async e=>{
  e.preventDefault();const pw=$('password').value;$('password').value='';const submit=e.submitter;submit.disabled=true;notice('Unlocking…');
  try{const data=await api('login',{password:pw});state.sessionRevision++;updateAuth(data);notice('Workspace unlocked. Enter a GitHub repository.');}
  catch(error){notice(error.message);}finally{submit.disabled=false;}
};
$('lock').onclick=async()=>{
  state.sessionRevision++;clearProject();updateAuth({authenticated:false,aiEnabled:false});
  try{await api('logout');notice('Workspace locked. Source sample cleared from the workspace.');}
  catch{notice('Sign-out could not be confirmed. Reload before continuing; the session may still be active.');}
};
function clearProject(){
  state.epoch++;state.current=null;state.focus='';state.answer='';state.preview=null;state.questionIndex=0;state.progress={tours:{},questions:{}};
  for(const id of ['stack','scripts','layers','edges','routes','files','source','signals','tour-list','practice-evidence','criteria','output','context-list','metrics','project-meta'])$(id).replaceChildren();
  for(const id of ['name','description','coverage','filename','file-info','question-count','practice-question','question-status','focus','progress-text','tutor-status','search-count','repo','ref','scope']){if($(id).tagName==='INPUT')$(id).value='';else text(id,'');}
  $('github-file').hidden=true;$('github-file').removeAttribute('href');
  $('answer').value='';$('question').value='';$('search').value='';$('workspace').hidden=true;$('welcome').hidden=false;
  $('output-wrap').hidden=true;invalidatePreview();window.scrollTo(0,0);
}
$('new-project').onclick=()=>{clearProject();notice(state.auth?'Choose the next repository.':'Choose a demo or unlock your workspace.');};
async function loadProject(action,data={}){
  if(state.pending)return;state.pending=true;
  const revision=state.sessionRevision;
  $('import').disabled=$('demo').disabled=true;notice(action==='demo'?'Opening demo…':'Reading committed source files. This can take up to 40 seconds…');
  try{const result=await api(action,data);if(revision!==state.sessionRevision)return;state.epoch++;state.current=result;state.focus=result.project.files[0]?.path||'';state.questionIndex=0;state.answer='';state.ai=result.aiEnabled;state.progress=readProgress();render();notice('Project loaded.');}
  catch(error){notice(error.message);}finally{state.pending=false;$('import').disabled=$('demo').disabled=false;}
}
$('import-form').onsubmit=e=>{e.preventDefault();loadProject('import',{repo:$('repo').value,ref:$('ref').value.trim(),scope:$('scope').value.trim()});};
$('demo').onclick=()=>loadProject('demo');
function sourceLink(path,line=1,label){
  const b=el('button',label||path+(line>1?':'+line:''),'source-link');b.type='button';
  b.onclick=()=>{showFile(path,line);tab('code');scrollLine(line);};return b;
}
function chip(value){return el('span',value,'chip');}
function empty(container,message){container.append(el('p',message,'hint'));}
function progressKey(){
  const p=state.current.project;
  // Local progress contains only checklist IDs and self-ratings, not source or written answers.
  const value=p.name+'|'+(p.sha||'demo-v2')+'|'+(p.scope||'')+'|'+p.files.map(f=>f.path).join('|');
  let h=2166136261;for(const c of value){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}
  return 'rm-progress-v2-'+(h>>>0).toString(16);
}
function readProgress(){try{const data=JSON.parse(localStorage.getItem(progressKey())||'{}');return {tours:data?.tours&&typeof data.tours==='object'?data.tours:{},questions:data?.questions&&typeof data.questions==='object'?data.questions:{}};}catch{return {tours:{},questions:{}};}}
function saveProgress(){try{localStorage.setItem(progressKey(),JSON.stringify(state.progress));}catch{ /* Study remains available when storage is disabled. */ }renderProgress();}
function renderProgress(){
  const {architecture,questions}=state.current.analysis;
  const total=architecture.tours.length+questions.length;
  const tours=architecture.tours.filter(t=>state.progress.tours[t.path]===true).length;
  const practiced=questions.filter(q=>['practiced','confident'].includes(state.progress.questions[q.id])).length;
  const confident=questions.filter(q=>state.progress.questions[q.id]==='confident').length;
  const percent=total?Math.round(100*(tours+practiced)/total):0;
  $('progress-meter').value=percent;text('progress-percent',percent+'%');
  text('progress-text',`${tours}/${architecture.tours.length} tour steps · ${practiced}/${questions.length} questions practiced · ${confident} independently explained`);
}
$('reset-progress').onclick=()=>{if(!state.current||!confirm('Reset the self-reported learning progress for this source sample?'))return;state.progress={tours:{},questions:{}};saveProgress();renderTours();showQuestion(false);};
function render(){
  const {project:p,analysis:a}=state.current;
  $('welcome').hidden=true;$('workspace').hidden=false;text('name',p.name);text('description',p.description||'No repository description supplied.');
  $('project-meta').replaceChildren(chip(p.branch),chip(p.sha?p.sha.slice(0,10):'Illustrative demo'),chip(p.private?'Private source':'Public source'),...(p.scope?[chip('Focus: '+p.scope)]:[]));
  text('coverage',`${p.files.length} sampled of ${p.total} files · ${p.eligible} eligible${p.scope?' in focus scope + root manifest/docs':''}. ${p.truncated?'GitHub tree truncated. ':''}${p.failures?p.failures+' reads failed. ':''}${p.stopped?'Import stopped early. ':''}Source not executed.`);
  const cards=[['Files studied',p.files.length],['Technologies',a.stack.length],['Import links',a.architecture.edges.length],['Practice prompts',a.questions.length]];
  $('metrics').replaceChildren(...cards.map(([l,v])=>{const d=el('div','','metric');d.append(el('strong',v),el('span',l));return d;}));
  $('stack').replaceChildren(...a.stack.map(t=>{const d=el('div','','tile');d.append(el('strong',t.name),el('p',t.topic),sourceLink(t.evidence));return d;}));
  if(!a.stack.length)empty($('stack'),'No recognized technology declarations found in the imported sample.');
  $('scripts').replaceChildren(...a.entries.map(e=>{const d=el('div','','record');d.append(sourceLink(e.path),el('pre',JSON.stringify(e.scripts,null,2)));return d;}));
  if(!a.entries.length)empty($('scripts'),'No npm startup or build scripts identified.');
  renderArchitecture();renderTours();renderProgress();showQuestion();$('search').value='';renderFiles();showFile(state.focus);
  $('question').value='';$('mode').value='architecture';$('level').value='Intermediate';$('output-wrap').hidden=true;$('output').replaceChildren();invalidatePreview();text('tutor-status','');
  text('ai-note',state.ai?'Review source excerpts before authorizing AI explanations.':'AI requires an unlocked workspace with OPENAI_API_KEY configured. Offline study is available.');
  $('preview').disabled=!state.ai;tab('overview');window.scrollTo(0,0);
}
function renderArchitecture(){
  const a=state.current.analysis.architecture;
  $('layers').replaceChildren(...a.groups.map(g=>{const d=el('div','','layer');d.append(el('strong',g.layer+' ('+g.files.length+')'),...g.files.map(p=>sourceLink(p)));return d;}));
  $('edges').replaceChildren(...a.edges.map(e=>{const d=el('div','','record');d.append(sourceLink(e.from,e.line),el('span','→','arrow'),sourceLink(e.to));return d;}));
  if(!a.edges.length)empty($('edges'),'No resolved relative imports in this sample. Aliases, dynamic imports and omitted files may hide other relationships.');
  $('routes').replaceChildren(...a.routes.map(r=>{const d=el('div','','record');d.append(chip(r.method),el('strong',r.route),el('p',r.kind,'hint'),sourceLink(r.path,r.line));return d;}));
  if(!a.routes.length)empty($('routes'),'No matching HTTP route declarations in this source sample.');
}
$('search').oninput=renderFiles;
function renderFiles(){
  if(!state.current)return;const query=$('search').value.trim().toLowerCase();
  const list=state.current.project.files.filter(f=>!query||f.path.toLowerCase().includes(query)||f.content.toLowerCase().includes(query));
  text('search-count',list.length+' matching files');
  $('files').replaceChildren(...list.map(f=>{const b=el('button',f.path,'file'+(state.focus===f.path?' selected':''));b.onclick=()=>{let line=1;if(query){const idx=f.content.split('\n').findIndex(l=>l.toLowerCase().includes(query));if(idx>=0)line=idx+1;}showFile(f.path,line);scrollLine(line);};return b;}));
}
function showFile(path,line=1){
  if(!state.current)return;const p=state.current.project,f=p.files.find(x=>x.path===path);if(!f)return;
  if(state.focus!==path){state.focus=path;invalidatePreview();}
  const m=state.current.analysis.architecture.modules.find(x=>x.path===path);
  text('filename',path);text('file-info',`${m?.layer||'Source'} · ${f.content.split('\n').length} lines · read-only imported content`);
  $('signals').replaceChildren(...(m?.signals||[]).map(s=>sourceLink(path,s.line,s.label+' · L'+s.line)));
  const lines=f.content.split('\n'),start=lines.length>1500?Math.max(0,Math.min(line-500,lines.length-1500)):0,end=Math.min(lines.length,start+1500);
  const rows=lines.slice(start,end).map((l,i)=>{const number=start+i+1,row=el('div','','line'+(number===line?' focused':''));row.id='source-line-'+number;row.append(el('span',number,'line-number'),el('span',l||' '));return row;});
  $('source').replaceChildren(...(start>0?[el('button','Show earlier lines','quiet')]:[]),...rows,...(end<lines.length?[el('button','Show later lines','quiet')]:[]));
  if(start>0)$('source').firstElementChild.onclick=()=>showFile(path,Math.max(1,start-500));
  if(end<lines.length)$('source').lastElementChild.onclick=()=>showFile(path,Math.min(lines.length,end+500));
  if(start>0||end<lines.length)text('file-info',`${m?.layer||'Source'} · lines ${start+1}–${end} of ${lines.length}`);
  $('github-file').hidden=!p.sha;if(p.sha)$('github-file').href='https://github.com/'+p.name.split('/').map(encodeURIComponent).join('/')+'/blob/'+encodeURIComponent(p.sha)+'/'+path.split('/').map(encodeURIComponent).join('/')+'#L'+line;
  text('focus','Current source focus: '+path);renderFiles();
}
function scrollLine(line){requestAnimationFrame(()=>{const row=$('source-line-'+line);if(row){const source=$('source');source.scrollTop+=row.getBoundingClientRect().top-source.getBoundingClientRect().top-source.clientHeight/3;};});}
function renderTours(){
  const tours=state.current.analysis.architecture.tours;
  $('tour-list').replaceChildren(...tours.map((t,i)=>{
    const d=el('article','','tour'),head=el('div','','between'),title=el('strong',`${i+1}. ${t.title}`),label=el('label','','tour-check'),check=document.createElement('input');check.type='checkbox';check.checked=state.progress.tours[t.path]===true;d.classList.toggle('checked',check.checked);check.onchange=()=>{state.progress.tours[t.path]=check.checked;d.classList.toggle('checked',check.checked);saveProgress();};label.append(check,el('span','Studied'));head.append(title,label);
    const row=el('div','','inline wrap');const teach=el('button','Teach this step','secondary');teach.onclick=()=>{showFile(t.path,t.line);openTutor('lesson',t.goal);};row.append(sourceLink(t.path,t.line),teach);d.append(head,el('p',t.goal),row);return d;
  }));
  if(!tours.length)empty($('tour-list'),'No guided steps available.');
}
function showQuestion(clear=true){
  const q=state.current.analysis.questions[state.questionIndex],n=state.current.analysis.questions.length;
  text('question-count',n?`QUESTION ${state.questionIndex+1} / ${n}`:'NO QUESTIONS');
  text('practice-question',q?.question||'No interview questions could be generated for this sample.');
  $('practice-evidence').replaceChildren(...(q?[sourceLink(q.evidence,q.line)]:[]));
  text('criteria',q?.criteria||'');$('criteria').hidden=true;
  if(clear)$('answer').value='';
  const rating=q?state.progress.questions[q.id]:null;text('question-status',rating==='confident'?'Explained independently':rating==='practiced'?'Practiced':'Not practiced');
  for(const id of ['next','grade','show-criteria','mark-practiced','mark-confident'])$(id).disabled=!q;
}
$('next').onclick=()=>{state.questionIndex=(state.questionIndex+1)%state.current.analysis.questions.length;showQuestion();};
$('show-criteria').onclick=()=>{$('criteria').hidden=!$('criteria').hidden;};
function markQuestion(rating){const q=state.current.analysis.questions[state.questionIndex];if(!q)return;state.progress.questions[q.id]=rating;saveProgress();showQuestion(false);}
$('mark-practiced').onclick=()=>markQuestion('practiced');$('mark-confident').onclick=()=>markQuestion('confident');
function invalidatePreview(){state.contextRevision++;state.preview=null;$('context').hidden=true;$('context-list').replaceChildren();$('consent').checked=false;$('ask').disabled=true;}
function openTutor(mode,question=''){state.answer=mode==='feedback'?state.answer:'';$('mode').value=mode;$('question').value=question;invalidatePreview();text('tutor-status','');tab('tutor');}
$('architecture-ai').onclick=()=>openTutor('architecture','Explain the observed architecture and any missing evidence.');
$('pitch').onclick=()=>openTutor('architecture','Prepare a 60-second and a 3-minute technical interview pitch. Separate verified behavior from my own contributions, which you cannot infer.');
$('explain-file').onclick=()=>openTutor('walkthrough','Explain the selected file line by line, focusing on its role, inputs, outputs, dependencies, tradeoffs and failures.');
$('grade').onclick=()=>{const q=state.current.analysis.questions[state.questionIndex];if(!q||!$('answer').value.trim()){text('question-status','Write an answer first.');return;}state.answer=$('answer').value;showFile(q.evidence,q.line);openTutor('feedback',q.question);};
for(const id of ['mode','level','question'])$(id).addEventListener(id==='question'?'input':'change',()=>invalidatePreview());
function tutorInput(){return {project:state.current.project,proof:state.current.proof,mode:$('mode').value,question:'Explanation level: '+$('level').value+'. '+$('question').value,answer:$('mode').value==='feedback'?state.answer:'',focus:$('mode').value==='architecture'?'':state.focus};}
$('preview').onclick=async()=>{
  if(!state.ai||!state.current)return;
  if($('mode').value==='feedback'&&!state.answer.trim()){text('tutor-status','Write an answer in Interview practice and choose Get AI feedback.');return;}
  invalidatePreview();const epoch=state.epoch,revision=state.contextRevision,input=tutorInput();$('preview').disabled=true;text('tutor-status','Selecting relevant source excerpts…');
  try{
    const data=await api('context',input);
    if(epoch!==state.epoch||revision!==state.contextRevision)return;
    state.preview={input,context:data.context};$('context').hidden=false;
    $('context-list').replaceChildren(...data.context.map(c=>{
      const wrap=el('div','','context-item'),lab=el('label','','context-check'),ck=document.createElement('input');ck.type='checkbox';ck.checked=true;ck.value=c.path;ck.onchange=()=>{$('consent').checked=false;updateAsk();};
      lab.append(ck,el('span',c.path+' · lines '+c.startLine+'–'+c.endLine+(c.partial?' (excerpt)':'')));const detail=el('details');detail.append(el('summary','Review source excerpt'),el('pre',c.lines));wrap.append(lab,detail);return wrap;
    }));
    text('tutor-status',data.context.length+' source excerpts selected. No AI request sent yet.');updateAsk();
  }catch(e){if(epoch===state.epoch)text('tutor-status',e.message);}finally{$('preview').disabled=!state.ai;}
};
const selectedPaths=()=>[...$('context-list').querySelectorAll('input:checked')].map(x=>x.value);
function updateAsk(){$('ask').disabled=!state.preview||!$('consent').checked||!selectedPaths().length;}
$('consent').onchange=updateAsk;
$('ask').onclick=async()=>{
  if(!state.preview||!$('consent').checked)return;
  const epoch=state.epoch,revision=state.contextRevision,input=state.preview.input,paths=selectedPaths();
  $('consent').checked=false;updateAsk();$('preview').disabled=true;text('tutor-status','Generating explanation from authorized excerpts…');$('output-wrap').hidden=true;
  try{const result=await api('tutor',{...input,contextPaths:paths,consent:true});if(epoch!==state.epoch||revision!==state.contextRevision)return;renderOutput(result.output,result.context);$('output-wrap').hidden=false;text('tutor-status','Explanation ready. Review citations against your code.');}
  catch(e){if(epoch===state.epoch&&revision===state.contextRevision)text('tutor-status',e.message);}
  finally{$('preview').disabled=!state.ai;updateAsk();}
};
function renderOutput(output,context){
  const d=$('output');d.replaceChildren();let last=0;
  for(const m of output.matchAll(/\[([^\]\n]+):L(\d+)(?:-L?(\d+))?\]/g)){
    d.append(document.createTextNode(output.slice(last,m.index)));
    const line=Number(m[2]),end=Number(m[3]||m[2]);const e=context.find(c=>c.path===m[1]&&line>=c.startLine&&line<=c.endLine&&end>=line&&end<=c.endLine);
    if(e)d.append(sourceLink(e.path,line,m[0]));else d.append(document.createTextNode(m[0]));
    last=m.index+m[0].length;
  }
  d.append(document.createTextNode(output.slice(last)));
}
$('copy-output').onclick=async()=>{try{await navigator.clipboard.writeText($('output').textContent);text('tutor-status','Explanation copied.');}catch{text('tutor-status','Select the explanation text to copy it manually.');}};
refreshStatus();
