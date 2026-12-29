import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url));const dist=fs.realpathSync(path.join(root,'admin/dist'));
const deadline=Date.parse(process.env.FL_B7_EXPIRES_AT??'');if(!Number.isFinite(deadline)||deadline<=Date.now())throw Error('DEADLINE_REQUIRED');
const csp="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; object-src 'none'";
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon','.woff2':'font/woff2'};
function error(res,status){res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({statusCode:status,code:'B7_LOCAL_UNAVAILABLE'}));}
const server=http.createServer((req,res)=>{
 if(!['127.0.0.1:5177','localhost:5177'].includes(req.headers.host??''))return error(res,403);
 if(req.headers.origin&&!['http://127.0.0.1:5177','http://localhost:5177'].includes(req.headers.origin))return error(res,403);
 if(req.url?.startsWith('/api/')){
  const headers={...req.headers,host:'127.0.0.1:4317'};delete headers['proxy-authorization'];delete headers.upgrade;headers.connection='close';
  const proxy=http.request({hostname:'127.0.0.1',port:4317,path:req.url,method:req.method,headers,timeout:20000},response=>{res.writeHead(response.statusCode??502,response.headers);response.pipe(res)});
  proxy.on('error',()=>{if(!res.headersSent)error(res,502);else res.destroy()});proxy.on('timeout',()=>proxy.destroy());req.pipe(proxy);return;
 }
 if(!['GET','HEAD'].includes(req.method??''))return error(res,403);
 let file;try{const p=decodeURIComponent(new URL(req.url??'/','http://127.0.0.1:5177').pathname);if(p.includes('..')||p.split('/').some(x=>x.startsWith('.')))return error(res,403);file=fs.realpathSync(path.join(dist,p==='/'?'index.html':p));if(!file.startsWith(dist+path.sep)||!fs.statSync(file).isFile())return error(res,403);}catch{return error(res,404)}
 res.writeHead(200,{'Content-Type':mime[path.extname(file)]??'application/octet-stream','Cache-Control':'no-store','Content-Security-Policy':csp,'X-Content-Type-Options':'nosniff'});if(req.method==='HEAD')res.end();else fs.createReadStream(file).pipe(res);
});
server.listen(5177,'127.0.0.1',()=>process.stdout.write(JSON.stringify({status:'B7_ADMIN_READY',host:'127.0.0.1',port:5177,staticBuild:true})+'\n'));
let stopping=false;function stop(){if(stopping)return;stopping=true;server.close(()=>process.exit(0));server.closeAllConnections();}
process.on('SIGTERM',stop);process.on('SIGINT',stop);setTimeout(stop,deadline-Date.now());
