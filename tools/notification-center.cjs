'use strict';
// Local-only alternative to typing a token. The browser never sees the Git credential.
const http = require('node:http');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {randomBytes} = require('node:crypto');
const {execFileSync, spawn} = require('node:child_process');
const folder=join(__dirname,'../docs/notifications');
const api=require(join(folder,'api.js'));
const client = `'use strict';
async function call(body) {
 const r=await fetch('session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const result=await r.json();
 if (!r.ok) throw new Error(result.error || 'Restart the local dashboard.');
 return result;
}
window.notifyApi=Object.freeze({local:true,load:()=>call({action:'load'}),publish:(_,revision,message)=>call({action:'publish',revision,message})});`;
function credential() {
 const raw=execFileSync('git',['credential','fill'],{
  input:'protocol=https\nhost=github.com\npath=badgujarkunal93-blip/rustpdf.git\n\n',
  windowsHide:true,encoding:'utf8',stdio:['pipe','pipe','ignore'],timeout:30000,
  env:{...process.env,GIT_TERMINAL_PROMPT:'0',GCM_INTERACTIVE:'never'}
 });
 const token=raw.match(/^password=(.+)$/m)?.[1];
 if(!token) throw Error('GitHub credentials unavailable.');
 return token;
}
function start(open=true) {
 const prefix='/'+randomBytes(32).toString('hex')+'/';
 const types=new Map([['','text/html'],['style.css','text/css'],['app.js','text/javascript'],['api.js','text/javascript'],['rustpdf.png','image/png']]);
 let origin,busy=false;
 const server=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'self'; script-src 'self'; connect-src 'self'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  if('http://'+req.headers.host!==origin || !req.url.startsWith(prefix))return res.writeHead(404).end();
  const path=req.url.slice(prefix.length);
  if(req.method==='GET' && types.has(path)){
   res.setHeader('Content-Type',types.get(path)+'; charset=utf-8');
   return res.end(path==='api.js'?client:readFileSync(join(folder,path||'index.html')));
  }
  if(req.method!=='POST'||path!=='session'||req.headers.origin!==origin||req.headers['content-type']!=='application/json')
   return res.writeHead(403).end();
  res.setHeader('Content-Type','application/json');
  if(busy)return res.writeHead(409).end('{"error":"Another request is running."}');
  busy=true;
  try {
   req.setEncoding('utf8');
   let raw='';
   for await(const part of req){raw+=part;if(raw.length>12000)throw Error('Request too large.');}
   const body=JSON.parse(raw);
   let token;
   try {token=credential();} catch {throw Error('Sign in to GitHub with Git Credential Manager first.');}
   if(body.action==='load')res.end(JSON.stringify(await api.load(token)));
   else if(body.action==='publish')res.end(JSON.stringify(await api.publish(token,body.revision,body.message)));
   else throw Error('Unknown request.');
  }catch(error){res.writeHead(400).end(JSON.stringify({error:error.message}));}
  finally{busy=false;}
 });
 server.listen(0,'127.0.0.1',()=>{
  origin='http://127.0.0.1:'+server.address().port;
  server.url=origin+prefix;
  if(open){
   console.log('Close this window to stop the dashboard.\n'+server.url);
   spawn(process.platform==='win32'?'explorer.exe':process.platform==='darwin'?'open':'xdg-open',[server.url],{windowsHide:true});
  }
 });
 return server;
}
module.exports={start};
if(require.main===module)start();
