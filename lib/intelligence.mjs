import path from 'node:path/posix';
const patterns = [
  ['React hooks', /\buse(?:State|Effect|Memo|Callback|Reducer|Ref|Context)\s*\(/],
  ['Client component', /^(?:\s*)['"]use client['"]/],
  ['HTTP route/middleware', /\b(?:app|router|fastify|server)\.(?:get|post|put|delete|patch|use)\s*\(/],
  ['Database interaction', /\b(?:prisma|db|pool|collection)\.\w+/],
  ['Async operation', /\b(?:async|await)\b/],
  ['Request to API', /\b(?:fetch|axios\.(?:get|post|put|delete))\s*\(/],
  ['Authentication', /\b(?:jwt\.verify|verifyToken|getServerSession|auth\(|passport\.)/],
  ['Validation', /\b(?:safeParse|parseAsync|z\.object|validate\()/],
  ['Error handling', /\b(?:catch\s*\(|throw new Error|next\(err)/],
  ['Test assertion', /\b(?:expect|assert\.\w+|describe|test)\s*\(/],
  ['NestJS controller', /@Controller\s*\(/],
  ['Dependency injection', /@Injectable\s*\(/]
];
export function locate(pathname, text, regex) {
  const lines=text.split('\n');
  const idx=lines.findIndex(l=>regex.test(l));
  return idx<0?null:{path:pathname,line:idx+1};
}
export function classify(p) {
  if (/(^|\/)(test|tests|__tests__|spec)(\/|$)|\.(test|spec)\./i.test(p))return 'Testing';
  if (/schema\.prisma$|\.(sql|prisma)$|(?:^|\/)(db|database|models?|migrations?)(?:\/|\.)/i.test(p))return 'Data';
  if (/\/(api|routes?|controllers?|services?|middleware)(?:\/|\.)|^(?:api|routes?|controllers?|services?|middleware)\b|(?:^|\/)(server|app)\.[cm]?[jt]s$/i.test(p))return 'Backend';
  if (/\.(tsx|jsx|vue|svelte|css|html)$|(?:^|\/)(pages?|components?|hooks?|views?)\//i.test(p))return 'Frontend';
  if (/package\.json$|Dockerfile$|config\.|\.ya?ml$|tsconfig/i.test(p))return 'Configuration';
  if (/\.md$/i.test(p))return 'Documentation';
  return 'Shared code';
}
const extensions=['','.ts','.tsx','.js','.jsx','.mjs','.cjs','.mts','.cts','.json','.css','.vue','.svelte'];
function resolveImport(from,spec,known) {
  if(!spec.startsWith('.'))return null;
  const base=path.normalize(path.join(path.dirname(from),spec));
  const variants=[base,base.replace(/\.(?:m?js|jsx|cjs)$/,'')];
  for(const v of variants)for(const ext of extensions)for(const candidate of [v+ext,v+'/index'+ext])if(known.has(candidate))return candidate;
  return null;
}
export function inspect(project) {
  const known=new Set(project.files.map(f=>f.path));
  const modules=[],edges=[],routes=[],tours=[];
  for(const f of project.files) {
    const layer=classify(f.path),signals=[],symbols=[];
    const isJs=/\.(?:[cm]?[jt]sx?|vue|svelte)$/.test(f.path);
    if(isJs){
      for(const [label,pattern] of patterns){const evidence=locate(f.path,f.content,pattern);if(evidence)signals.push({label,...evidence});}
      for(const [i,line] of f.content.split('\n').entries()){
        if(/^\s*(?:\/\/|\*|\/\*)/.test(line))continue;
        for(const m of line.matchAll(/\b(?:function|class|const|interface|type)\s+([\w$]+)/g))if(symbols.length<20)symbols.push({name:m[1],line:i+1});
        for(const m of line.matchAll(/(?:\bfrom\s*|\bimport\s*|\brequire\s*\(\s*)['"]([^'"]+)['"]/g)){
          const target=resolveImport(f.path,m[1],known);
          if(target&&target!==f.path&&edges.length<600&&!edges.some(e=>e.from===f.path&&e.to===target))edges.push({from:f.path,to:target,line:i+1});
        }
        const m=line.match(/\b(?:app|router|fastify|server)\.(get|post|put|patch|delete|options|head)\s*\(\s*['"]([^'"]+)['"]/i);
        if(m&&routes.length<120)routes.push({method:m[1].toUpperCase(),route:m[2],path:f.path,line:i+1,kind:'Declared path; router mount prefix may differ'});
        const n=line.match(/\bexport\s+(?:async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/);
        if(n&&/(?:^|\/)app\/.*route\.[jt]sx?$/.test(f.path)&&routes.length<120){
          const route=f.path.slice(f.path.indexOf('app/')+3).replace(/\/route\.[jt]sx?$/,'').replace(/\/\([^/]+\)/g,'')||'/';
          routes.push({method:n[1],route,path:f.path,line:i+1,kind:'Next.js convention; verify route configuration'});
        }
      }
    }
    modules.push({path:f.path,layer,signals,symbols,lines:f.content.split('\n').length});
  }
  const order=['Documentation','Configuration','Frontend','Backend','Data','Shared code','Testing'];
  const groups=order.map(layer=>({layer,files:modules.filter(m=>m.layer===layer).map(m=>m.path)})).filter(g=>g.files.length);
  const learning={
    Documentation:'Explain the project problem, intended users and documented constraints; verify claims against implementation.',
    Configuration:'Explain dependencies, development commands, environment settings and what happens at startup.',
    Frontend:'Trace user interaction, rendering/state and the request or data boundary.',
    Backend:'Explain the request lifecycle, validation, business rules, errors and response.',
    Data:'Describe data structures, access methods, constraints, transactions and failure cases.',
    'Shared code':'Explain the module contract, callers, dependencies and tradeoffs.',
    Testing:'Explain the behavior under test, assertions, edge cases and missing coverage.'
  };
  for(const g of groups)for(const p of g.files.slice(0,3)){
    const m=modules.find(x=>x.path===p);
    tours.push({title:g.layer+' · '+p.split('/').at(-1),path:p,line:m.signals[0]?.line||m.symbols[0]?.line||1,goal:learning[g.layer],layer:g.layer});
  }
  return {modules,edges,routes,groups,tours};
}
function tokens(value){return String(value).toLowerCase().match(/[a-z0-9_$-]{3,}/g)||[];}
export function retrieve(project,{focus='',question='',answer='',mode='ask'}={}){
  const terms=[...new Set(tokens(question+' '+answer))].slice(0,160);
  const map=inspect(project);
  const linked=new Set(map.edges.filter(e=>e.from===focus||e.to===focus).flatMap(e=>[e.from,e.to]));
  const ranked=project.files.map(f=>{
    const name=f.path.toLowerCase(),content=f.content.toLowerCase();
    const score=(f.path===focus?10000:0)+(linked.has(f.path)?100:0)+terms.reduce((n,t)=>n+(name.includes(t)?8:0)+(content.includes(t)?1:0),0)+(/(?:^|\/)package\.json$|^readme\.md$/i.test(f.path)?8:0);
    return {f,score};
  }).sort((a,b)=>b.score-a.score||a.f.path.localeCompare(b.f.path));
  let budget=32000;const result=[];
  for(const {f} of ranked.slice(0,10)){
    const lines=f.content.split('\n');
    const lineScore=lines.map((l,i)=>({i,score:terms.reduce((n,t)=>n+(l.toLowerCase().includes(t)?1:0),0)})).sort((a,b)=>b.score-a.score||a.i-b.i);
    let start=0;
    if(f.content.length>6600&&lineScore[0]?.score>0)start=Math.max(0,lineScore[0].i-15);
    let text='',end=start;
    for(let i=start;i<lines.length;i++){const row=`${i+1}: ${lines[i]}\n`;if(text.length+row.length>Math.min(6600,budget))break;text+=row;end=i+1;}
    if(!text&&budget>100){const row=`${start+1}: ${lines[start]}`;text=row.slice(0,Math.min(6600,budget));end=start+1;}
    if(text){result.push({path:f.path,startLine:start+1,endLine:end,lines:text,partial:start>0||end<lines.length||text.length<lines[start].length});budget-=text.length;}
    if(budget<100)break;
  }
  return result;
}
