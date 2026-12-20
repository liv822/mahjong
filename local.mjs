import {DatabaseSync} from 'node:sqlite';
import {readFileSync,statSync} from 'node:fs';
import http from 'node:http';
import {gzipSync} from 'node:zlib';
const project=new URL('./',import.meta.url);
const db=new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('drizzle/0000_rooms.sql',project),'utf8'));
const DB={prepare(sql){
  const stmt=db.prepare(sql);
  return {bind(...a){return {first:()=>stmt.get(...a),run:()=>({meta:stmt.run(...a)})}}}
}};
const dist=new URL('dist/server/index.js',project);
const port=Number(process.env.PORT)||5196;
async function handle(req,res){
  try{
    const url='http://'+req.headers.host+req.url;
    const data=[];for await(const b of req)data.push(b);
    const api=(await import(dist.href+'?build='+statSync(dist).mtimeMs)).default;
    const r=await api.fetch(new Request(url,{method:req.method,headers:req.headers,body:data.length?Buffer.concat(data):undefined}),{DB});
    let bytes=Buffer.from(await r.arrayBuffer()),code=r.status,headers=Object.fromEntries(r.headers);
    if(/gzip/.test(req.headers['accept-encoding'])&&/^(text|application)/.test(headers['content-type'])&&bytes.length>1400){
      bytes=gzipSync(bytes);headers['content-encoding']='gzip'
    }
    res.writeHead(code,headers);res.end(bytes);
  }catch(e){console.error(e);res.writeHead(500);res.end('test failure')}
}
http.createServer(handle).listen(port,'127.0.0.1',()=>console.log('Local: http://127.0.0.1:'+port+'/'));
