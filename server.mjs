import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {Readable} from 'node:stream';
import {handleWorkspace} from './lib/workspace.mjs';
const port=Number(process.env.PORT||3030);
const assets={'/':['index.html','text/html; charset=utf-8'],'/app.js':['app.js','text/javascript; charset=utf-8'],'/style.css':['style.css','text/css; charset=utf-8'],'/logo.svg':['logo.svg','image/svg+xml']};
const headers={'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'",'Referrer-Policy':'no-referrer','Cache-Control':'no-store'};
const server=http.createServer(async(req,res)=>{
  try{
    if(![`127.0.0.1:${port}`,`localhost:${port}`].includes(req.headers.host)){res.writeHead(403);return res.end('Local host required.');}
    if(req.url==='/api/workspace'){
      const init={method:req.method,headers:req.headers};
      if(req.method!=='GET'&&req.method!=='HEAD'){init.body=Readable.toWeb(req);init.duplex='half';}
      const result=await handleWorkspace(new Request(`http://${req.headers.host}/api/workspace`,init));
      res.writeHead(result.status,Object.fromEntries(result.headers));return res.end(Buffer.from(await result.arrayBuffer()));
    }
    if(req.method==='GET'&&assets[req.url]){
      const [file,type]=assets[req.url];res.writeHead(200,{...headers,'Content-Type':type});
      return res.end(await readFile(new URL(`./public/${file}`,import.meta.url)));
    }
    res.writeHead(404,headers);res.end('Not found');
  }catch{if(!res.headersSent)res.writeHead(500,headers);res.end('Request failed');}
});
server.listen(port,'127.0.0.1',()=>console.log(`RepoMaster AI: http://127.0.0.1:${port}`));
