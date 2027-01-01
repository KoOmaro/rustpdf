const test=require('node:test');
const assert=require('node:assert/strict');
const api=require('../docs/notifications/api.js');
const {start}=require('./notification-center.cjs');
const msg={id:'test1',title:'A test',text:'Text --> <ok> 🧩',kind:'custom',url:'',platforms:['windows','android']};
function mock(t){
 let feed={schema:1,message:null},sha='initial',body='Notes\n<!-- rustpdf-updates:paused -->';
 const writes=[];
 const rows=[
  ['v0.3.7','RustPDF-0.3.7-Setup-x64.exe'],['v0.4.0','RustPDF-windows-x64-portable.zip'],
  ['desktop-v0.3.7','RustPDF-macOS-universal.dmg','RustPDF-linux-x64.tar.gz'],
  ['android-v0.6.1','RustPDF-0.6.1-universal.apk'],['v99.0.0','unrelated.zip']
 ].map(([tag_name,...files],id)=>({tag_name,id,draft:id===1,prerelease:false,assets:files.map(name=>({state:'uploaded',size:2,name})),get body(){return body;}}));
 t.mock.method(global,'fetch',async(url,options)=>{
  const root='https://api.github.com/repos/badgujarkunal93-blip/rustpdf';
  assert(url.startsWith(root));
  const route=url.slice(root.length);
  if(options.method!=='GET'){
   assert.equal(options.headers.Authorization,'Bearer mock');
   writes.push(route);
   const input=JSON.parse(options.body);
   if(route==='/contents/announcement.json'){
    assert.equal(input.branch,'notifications');
    assert.equal(input.sha,sha);
    feed=JSON.parse(Buffer.from(input.content,'base64'));
    sha+='x';
    return Response.json({content:{sha}});
   }
   assert.equal(route,'/releases/0');
   assert.deepEqual(Object.keys(input),['body']);
   body=input.body;
   return Response.json({body});
  }
  if(!route)return Response.json({permissions:{push:true}});
  if(route==='/contents/announcement.json?ref=notifications')return Response.json({sha,content:Buffer.from(JSON.stringify(feed)).toString('base64')});
  if(route==='/releases?per_page=100')return Response.json(rows);
  if(route==='/releases/0')return Response.json(rows[0]);
  throw Error('Unexpected path');
 });
 return {writes,get body(){return body;}};
}
test('stable packages, one feed, plain-text legacy Windows marker and withdrawal',async t=>{
 const m=mock(t);
 const state=await api.load('');
 assert.deepEqual(state.versions,{windows:'0.3.7',macos:'0.3.7',linux:'0.3.7',android:'0.6.1'});
 const live=await api.publish('mock',state.revision,msg);
 assert.equal(live.warning,undefined);
 assert.deepEqual((await api.load('')).message,msg);
 assert.equal(JSON.parse(m.body.match(/rustpdf-message:(.*) -->/)[1]).text,msg.text);
 await assert.rejects(api.publish('mock','initial',null),/Refresh/);
 await api.publish('mock',live.revision,null);
 assert.equal(m.body.trim(),'Notes\n<!-- rustpdf-updates:paused -->');
 assert.equal((await api.load('')).message,null);
});
test('reject invalid campaigns before writing and skip Windows for Android-only campaigns',async t=>{
 const m=mock(t);
 for(const invalid of [{platforms:[]},{kind:'app',url:'file:///tmp'},{title:'a\nb'},{text:'a'.repeat(281)},{url:'https://user:pass@example.org'}])
  await assert.rejects(api.publish('mock','initial',{...msg,...invalid}));
 await assert.rejects(api.publish('','initial',msg));
 assert.equal(m.writes.length,0);
 await api.publish('mock','initial',{...msg,kind:'star',platforms:['android']});
 assert.deepEqual(m.writes,['/contents/announcement.json']);
});
test('local session refuses foreign origins and exposes no credential to browser',async t=>{
 const server=start(false);
 t.after(()=>server.close());
 await new Promise(resolve=>server.once('listening',resolve));
 assert.equal((await fetch(server.url+'session',{method:'POST',headers:{origin:'https://example.com','content-type':'application/json'}})).status,403);
 assert.equal((await fetch(new URL('/',server.url))).status,404);
 assert.doesNotMatch(await (await fetch(server.url+'api.js')).text(),/Authorization|Bearer|github_pat_/);
});
