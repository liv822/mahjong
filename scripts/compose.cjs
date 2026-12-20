const fs=require('node:fs'),crypto=require('node:crypto');
const buf=f=>fs.readFileSync(__dirname+'/../src/'+f);
const read=f=>buf(f).toString('utf8');
const data=f=>buf(f).toString('base64');
const assets={};
function asset(name,type){
  const raw=buf(name);
  const stamp=crypto.createHash('sha256').update(raw).digest('hex').slice(0,12);
  const path='/media/'+stamp+'-'+name;
  assets[path]={type,body:raw.toString(type==='application/json'?'utf8':'base64')};
  return path;
}
const urls={
  players:asset('players.jpg','image/jpeg'),felt:asset('felt.jpg','image/jpeg'),
  speech:asset('speech.json','application/json')
};
const common=read('rules.js')+'\n'+read('engine.js')+'\n';
const bundle=names=>names.map(n=>read(n+'.js')).join('\n');
function makePage(offline){
  let style=read('style.css');
  for(const name of ['players','felt']){
    const path=offline?'data:image/jpeg;base64,'+data(name+'.jpg'):urls[name];
    style=style.replace('data:image/jpeg;base64,@'+name,path);
  }
  const css=style+['crystal','premium','chat','bubbles','live'].map(n=>read(n+'.css')).join('\n');
  const js=common+bundle(['qr','tiles','sound','recorder','relay','ui'])
    .replace('/*HITS*/',()=>read('hits.json')).replace('/*CLIPS*/',()=>offline?read('speech.json'):'null')
    .replace('/*SPEECH_URL*/',()=>JSON.stringify(offline?'':urls.speech))
    .replace('/*ROOMS*/',()=>bundle(['lobby','chat','bubbles','links','live']));
  new Function(js);
  let page=read('page.html').replace('/*CSS*/',()=>css).replace('/*JS*/',()=>js);
  if(!offline)page=page.replace('<style>',
    '<link rel="preload" href="'+urls.players+'" as="image"><link rel="preload" href="'+urls.felt+'" as="image"><style>');
  return page;
}
const html=makePage(false);
if(require.main!==module){
  module.exports={html,assets,common,read};
  return;
}
const mediaHandler=`
  if(url.pathname.startsWith('/media/')){
    const asset=ASSETS[url.pathname];
    if(!asset||!['GET','HEAD'].includes(request.method))return new Response('Not found',{status:404});
    let bytes=null;
    if(request.method!=='HEAD'){
      if(asset.type==='application/json')bytes=asset.body;
      else{
        const raw=atob(asset.body);
        bytes=new Uint8Array(raw.length);
        for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
      }
    }
    return new Response(bytes,{headers:{'Content-Type':asset.type,'Cache-Control':'public,max-age=31536000,immutable','X-Content-Type-Options':'nosniff'}});
  }`;
const hook='const url=new URL(request.url);';
if(!read('rooms.js').includes(hook))throw Error('Missing server request dispatcher');
const worker='const PAGE='+JSON.stringify(html)+';\nconst ASSETS='+JSON.stringify(assets)+';\n'+common+read('rooms.js').replace(hook,hook+mediaHandler);
fs.mkdirSync(__dirname+'/../worker',{recursive:true});
fs.writeFileSync(__dirname+'/../worker/index.js',worker);
if(process.argv[2])fs.writeFileSync(process.argv[2],makePage(true));
if(process.argv[3])fs.writeFileSync(process.argv[3],html);
console.log('Entry page '+Buffer.byteLength(html)+' bytes, '+Object.keys(assets).length+' cacheable media files');
