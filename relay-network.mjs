// Fixed trace with high delay. No network or live microphone.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
import vm from 'node:vm';
import {setTimeout as wait} from 'node:timers/promises';
const src=n=>readFileSync(new URL('./src/'+n+'.js',import.meta.url),'utf8');
let now=0;
const jobs=new Set(),callbacks=[];
const mock={
  window:{addEventListener(){}},document:{addEventListener(){}},
  btoa,atob,crypto:webcrypto,TextEncoder,
  performance:{now:()=>now},clearInterval:id=>jobs.delete(id),
  setInterval(fn,ms){const job={fn,ms,next:now+ms};jobs.add(job);return job}
};
const {AudioRelay,VoicePCM}=vm.runInNewContext(src('recorder')+';'+src('relay')+';({AudioRelay,VoicePCM})',mock);
const states=[],mail=[],errors=[],events=[],invariants=[];
const identity=async()=>{const i=await AudioRelay.identity();assert.equal(i.pub.length,88);assert.equal(atob(i.pub).length,65);assert.equal(atob(i.pub).charCodeAt(0),4);assert.equal(i.privateKey.extractable,false);return i;};
let change=0,reorder=0,corrupt=false,offline=false;
function audioMock(s){
  const node=()=>{
    const item={targets:new Set(),connect(dest){this.targets.add(dest)},disconnect(){this.targets.clear()}};
    s.nodes.push(item);
    return item;
  };
  return {
    state:'running',
    get currentTime(){return now/1000},
    sampleRate:[48000,44100,32000,24000][s.seat],destination:{},
    createBuffer(ch,len,rate){const pcm=new Float32Array(len);return {duration:len/rate,getChannelData:()=>pcm}},
    createMediaStreamSource(t){assert.equal(t,s.stream);return node()},
    createBiquadFilter(){return {...node(),frequency:{},Q:{}}},
    createGain(){return {...node(),gain:{}}},
    createScriptProcessor(){s.tap=node();return s.tap},
    createBufferSource(){const i=node();return Object.assign(i,{
      stop(){this.stopped=true},
      start(time){
        assert(!s.stopped);assert.equal(this.buffer.duration,.2);
        const pcm=this.buffer.getChannelData(0);
        const bins=[300,400,500,600].map(hz=>{
          let a=0,b=0;
          for(let i=0;i<pcm.length;i++){
            const phase=i*2*Math.PI*hz/12000;
            a+=pcm[i]*Math.sin(phase);
            b+=pcm[i]*Math.cos(phase);
          }
          return Math.hypot(a,b)/pcm.length;
        });
        const loudest=Math.max(...bins);
        const sender=loudest>.01?bins.indexOf(loudest):-1;
        if(sender===s.seat)invariants.push('Invalid speaker '+sender+' at '+s.seat);
        s.played.push({time,sender,node:this});
        callbacks.push({at:time*1000+200,fn:()=>{if(!this.stopped)this.onended?.()}});
      }
    })},
    close(){invariants.push('Closed context!')}
  };
}
function setup(s) {
  s.stopped=false;
  s.relay=AudioRelay.create({
    identity:s.identity,context:s.context,stream:s.stream,sid:s.sid,me:s.seat,
    onError:e=>errors.push([s.seat,e]),
    onLevel:(from,power)=>{
      if(!s.stopped&&from>=0&&from<=3&&from!==s.seat&&power<=1&&power>=0)s.levels.push([from,power]);
      else invariants.push('Invalid level');
    },
    request(data){
      if(s.stopped)invariants.push('sent after stop');
      if(++s.inflight>3)invariants.push('inflight > 3');
      const req=++s.requests;
      if(offline){s.inflight--;return Promise.reject(new Error('offline'))}
      if(data.packets) {
        if(s.muted)invariants.push('muted transmission');
        if(data.seq<=s.last)invariants.push('sequence order');
        s.last=data.seq;
        const encrypted=new Set();
        for(let [k,p] of Object.entries(data.packets)){
          const recipient=states[+k];
          if(recipient.sid!==p.to||s.seat===+k)invariants.push('misaddressed');
          const combined=[...(p.previous||[]),{seq:data.seq,body:p.body}];
          if(combined.length>3)invariants.push('too much queued audio');
          if(p.previous)events.push([now,s.seat,k,p.previous.length]);
          for(const {seq,body} of combined){
            if(body.length!==1640||btoa(atob(body))!==body||encrypted.has(body))invariants.push('malformed body');
            encrypted.add(body);
            mail.push({seat:s.seat,sid:s.sid,to:p.to,seq,body,at:now});
          }
        }
      }else if('seq' in data)invariants.push('sequence without packets');
      const rows=mail.filter(row=>row.to===s.sid && row.sid===states[row.seat].sid &&
         row.seq>data.since[row.seat]&&now-row.at<2000);
      const frames=rows.reverse().map(({seat,sid,seq,body})=>({seat,sid,seq,
        body:corrupt?(body[0]==='A'?'B':'A')+body.slice(1):body}));
      if(req%3===0&&frames.length)frames.push({...frames[0]});
      const lag=1.65*[490,400,429,410,498,440,470,582,499,528,438,449,510,512,555,452,445,464,775,579,600,432,392,475,514,451,540,434,589,427,512,566,433,453][(req+5*s.seat)%34];
      return new Promise(resolve=>callbacks.push({at:now+lag,fn:()=>{
        if(s.finished>req)reorder++;
        s.finished=Math.max(req,s.finished);s.inflight--;
        resolve({frames});
      }}));
    }
  });
}
const route=()=>{
  for(const s of states)if(!s.stopped){
    s.relay.update(states.filter(p=>!p.stopped&&p!==s)
      .map(p=>({seat:p.seat,sid:p.sid,pub:p.identity.pub,muted:p.muted})),s.muted);
  }
};
for(let i=0;i<4;i++){
  const s={seat:i,identity:await identity(),sid:(++change).toString(16).padStart(32,'0'),
    stream:{stop(){invariants.push('stream stopped')}},requests:0,last:0,nodes:[],played:[],levels:[],
    stopped:false,muted:false,inflight:0,finished:0};
  s.context=audioMock(s);states.push(s);setup(s);
}
function stop(s){s.relay.stop();s.stopped=true;assert(!s.tap?.onaudioprocess);assert(s.nodes.every(n=>!n.targets.size))}
async function run(ms,silent=false){
  for(let step=0;step<ms;step+=20){
    now+=20;
    for(const s of states){
      const h=s.context.sampleRate;
      if(s.tap?.onaudioprocess){
        const pcm=Float32Array.from({length:h/50},(_,i)=>silent?0:.2*Math.sin(i*(300+100*s.seat)*2*Math.PI/h));
        s.tap.onaudioprocess({inputBuffer:{getChannelData:()=>pcm}});
      }
    }
    for(const job of jobs) if(job.next<=now){job.next+=job.ms;job.fn()}
    for(let i=callbacks.length-1;i>=0;i--)if(callbacks[i].at<=now){callbacks.splice(i,1)[0].fn()}
    await wait(1);
  }
}

route();await run(20000);
for(const u of states)u.tap.onaudioprocess=null;
await run(3500);
let stalls=0,total=0,missing=0,worst=0;

for(const player of states){
 const rates=[],pauses=[];
 for(const src of states){
  if(src===player)continue;
  const frames=player.played.filter(x=>x.sender===src.seat);
  rates.push(frames.length);
  missing+=100-frames.length;
  for(const [i,f] of frames.entries()){
    if(!i)continue;
    const gap=f.time-frames[i-1].time-.2;
    if(gap>.025){stalls++;total+=gap;worst=Math.max(worst,gap)}
  }

  pauses.push(frames.filter((x,i)=>i&&x.time-frames[i-1].time>.225).length);
 }
 if(process.env.VERBOSE)console.log('seat',player.seat,'requests',player.requests,'sent',player.last,'received',rates,'pauses',pauses)
}
console.log('batches to recipients',events.length,'errors',errors,'invariants',invariants.length)

assert.deepEqual(errors,[]);assert.deepEqual(invariants,[]);

console.log('Four-party relay, synthetic 20 s test', 'stalls',stalls,'duration',total.toFixed(2),'max',worst.toFixed(2),'frames dropped of 1200',missing,'req',states.map(s=>s.requests).reduce((a,b)=>a+b));
assert(events.length>0, "congested link never grouped speech frames");
assert(missing>=0&&missing<120, "fewer than 90% of frames played");
assert(states.every(u=>u.last>=96&&u.requests<90));
for(const s of states)stop(s);
assert.equal(jobs.size,0);
