// Build the static asset bundle and API Worker for Cloudflare Workers.
const fs = require('node:fs');
const path = require('node:path');
const {html,assets,common,read} = require('./compose.cjs');
const dest = path.resolve(__dirname, '..', 'worker-dist');

function replaceOnce(input, marker, value) {
  const parts = input.split(marker);
  if (parts.length !== 2) throw Error('Unexpected source layout: '+marker);
  return parts.join(value);
}

const lobby = read('lobby.js').match(/^const publicApp=.+;$/m);
if (!lobby) throw Error('Missing invitation URL');
const page = replaceOnce(html, lobby[0], "const publicApp=location.origin+'/';");

// Workers serve images, audio and the homepage as static assets. Keep the room
// endpoint on the same origin, and delegate unmatched requests to the binding.
const rooms = read('rooms.js');
const cut = "  if(!['/','/index.html'].includes(url.pathname))";
if (rooms.split(cut).length !== 2) throw Error('Unexpected Worker dispatcher');
const run = '    try{return await run(request,env.DB);}';
const worker = common + replaceOnce(rooms.slice(0, rooms.indexOf(cut)), run,
  "    if(!env.DB)return json({error:'好友房尚未配置 D1 数据库，请绑定 DB 并重新部署。'},503);\n"+run)
  + "  if(url.pathname.startsWith('/api/'))return json({error:'接口不存在'},404);\n"
  + '  return env.ASSETS.fetch(request);\n}};\n';

fs.rmSync(dest,{recursive:true,force:true});
fs.mkdirSync(path.join(dest,'media'), {recursive:true});
for(const [key,asset] of Object.entries(assets)){
  if(!/^\/media\/[a-f0-9]{12}-[\w.-]+$/.test(key)||!page.includes(key))
    throw Error('Unexpected media path: '+key);
  const encoding=asset.type==='application/json'?'utf8':'base64';
  fs.writeFileSync(path.join(dest,key), Buffer.from(asset.body,encoding));
}
fs.writeFileSync(path.join(dest,'index.html'),page);
fs.writeFileSync(path.join(dest,'_worker.js'),worker);
fs.writeFileSync(path.join(dest,'.assetsignore'),'_worker.js\n');
fs.writeFileSync(path.join(dest,'_headers'),`/*
  Referrer-Policy: no-referrer
  X-Content-Type-Options: nosniff
  Permissions-Policy: microphone=(self), camera=()
/media/*
  Cache-Control: public, max-age=31536000, immutable
`);
console.log('Cloudflare Workers static assets ready in '+dest);
