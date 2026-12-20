// 四人红中麻将 • 规则层只处理牌、动作和积分，不依赖界面或时间。
(() => {
  'use strict';
  const all = [0,1,2,3], NONE = {win:false,peng:false,kongs:[]};
  const count = (h,t) => h.filter(x=>x===t).length;
  const order = (a,b) => (a+1)%28 - (b+1)%28;
  const without = (h,t,n) => h.filter(x=>x!==t || n--<=0);
  const base=10;
  class Table {
    constructor(){
      this.players=all.map(()=>({score:1000}));
      this.dealer=0; this.round=0; this.history=[]; this.result=null;
      this.phase='idle'; this.level=1;
    }
    start(){
      if(this.result) this.dealer=this.result.winner<0 ? (this.dealer+1)%4 : this.result.winner;
      this.round++; this.result=null; this.log=[]; this.last=null;
      const deck=this.wall=Array.from({length:112},(_,i)=>i>>2);
      for(let i=111;i>0;i--){
        const j=Math.floor(Math.random()*(i+1));
        [deck[i],deck[j]]=[deck[j],deck[i]];
      }
      this.players=this.players.map(p=>({score:p.score,hand:deck.splice(-13).sort(order),melds:[],river:[]}));
      this.draw(this.dealer);
    }
    draw(i,afterKong=false){
      if(!this.wall.length) return this.finish(-1);
      const p=this.players[i];
      p.hand.sort(order).push(this.wall.pop());
      this.turn=i;this.drawn=true;this.afterKong=afterKong;this.phase='act';
      this.event={kind:'draw',i};
      return true;
    }
    // 所有决策仅使用自己的手牌与桌面可见信息。暗杠在本玩法中亮牌。
    unseen(i=0){
      const n=Array(28).fill(4);
      this.players[i].hand.forEach(t=>n[t]--);
      for(const p of this.players){
        p.river.forEach(t=>n[t]--);
        p.melds.forEach(m=>n[m.tile]-=m.kind==='peng'?3:4);
      }
      return n;
    }
    claims(i){
      if(!this.last || this.last.i===i || !this.wall.length) return NONE;
      const t=this.last.tile,h=this.players[i].hand,n=count(h,t);
      return {win:false,peng:n>=2 && h.filter(x=>x!==27).length>2,kongs:n===3?[t]:[]};
    }
    options(){
      if(this.phase==='claim') return this.claims(0);
      if(this.phase!=='act'||!this.drawn) return NONE;
      const {hand, melds}=this.players[this.turn];
      const kongs=this.wall.length ? [...new Set(hand)].filter(t=>t!==27 &&
        (count(hand,t)===4 || melds.some(m=>m.tile===t&&m.kind==='peng'))):[];
      return {win:MJ.win(hand,melds.length),peng:false,kongs};
    }
    discard(index){
      if(this.phase!=='act'||!Number.isInteger(index))return false;
      const i=this.turn,p=this.players[i],t=p.hand[index];
      if(t===undefined||t===27)return false;
      p.hand.splice(index,1);p.hand.sort(order);p.river.push(t);
      this.last={i,tile:t};this.phase='next';this.drawn=false;this.afterKong=false;
      this.event={kind:'discard',i,tile:t};this.log.push(this.event);
      return true;
    }
    take(i,kind){
      const {i:from,tile}=this.last,p=this.players[i];
      this.players[from].river.pop();this.last=null;
      p.hand=without(p.hand,tile,kind==='open'?3:2);
      p.melds.push({kind,tile,from});
      if(kind==='open')this.draw(i,true);
      else {this.drawn=false;this.phase='act';this.turn=i;}
      this.event={kind,i,tile,from};this.log.push(this.event);
      return true;
    }
    continueAfterDiscard(passed=false){
      const {i:from,tile:t}=this.last;
      if(!this.wall.length)return this.finish(-1);
      const i0=this.claims(0);
      if(!passed && (i0.peng||i0.kongs.length)){
        this.phase='claim';this.event={kind:'ask',i:0,tile:t};return true;
      }
      for(let k=1;k<=3;k++){
        const i=(from+k)%4;if(i===0)continue;
        const opt=this.claims(i);
        if(opt.kongs.length)return this.take(i,'open');
        if(opt.peng){
          const p=this.players[i],o=p.melds.length;
          const before=MJ.shanten(p.hand,o), after=without(p.hand,t,2);
          const d=MJ.choose(after,o+1,this.unseen(i));
          if(d===-1)continue;
          const ready=MJ.shanten(without(after,d,1),o+1);
          if(ready<before || (ready===before && before>0 && Math.random()<.38))return this.take(i,'peng');
        }
      }
      return this.draw((from+1)%4);
    }
    action(type,tile){
      const opt=this.options();
      if(this.phase==='claim'){
        if(type==='pass')return this.continueAfterDiscard(true);
        if(type==='peng'&&opt.peng)return this.take(0,'peng');
        if(type==='kong'&&opt.kongs.length&&(tile===undefined||opt.kongs.includes(tile)))return this.take(0,'open');
        return false;
      }
      if(this.phase!=='act')return false;
      const i=this.turn,p=this.players[i];
      if(type==='win'&&opt.win)return this.finish(i);
      if(type==='kong' && opt.kongs.includes(tile)){
        const m=p.melds.find(x=>x.kind==='peng'&&x.tile===tile);
        const kind=m?'add':'dark';
        if(m)m.kind=kind;
        else p.melds.push({kind,tile});
        p.hand=without(p.hand,tile,m?1:4);
        this.draw(i,true);
        this.event={kind,i,tile};this.log.push(this.event);
        return true;
      }
      return false;
    }
    step(){
      if(this.phase==='next')return this.continueAfterDiscard();
      if(this.phase!=='act'||this.turn===0)return false;
      const i=this.turn, p=this.players[i],opt=this.options();
      if(opt.win)return this.action('win');
      if(opt.kongs.length)return this.action('kong',opt.kongs[0]);
      const h=p.hand.filter(t=>t!==27);
      const miss=[.38,.10,0][this.level];
      const t=Math.random()<miss?h[Math.floor(Math.random()*h.length)]:MJ.choose(p.hand,p.melds.length,this.unseen(i));
      return this.discard(p.hand.lastIndexOf(t));
    }
    // 独立计算假设摸到某张牌的倍数，供听牌面板复用。
    odds(hand,melds,afterKong=false){
      const seven=!melds.length&&MJ.seven(hand);
      const luxury=seven&&hand.some(t=>t!==27&&count(hand,t)===4);
      const factors=[[luxury?'豪华七对':seven?'七对':'自摸',luxury?4:seven?2:1]];
      if(!hand.includes(27))factors.push(['无红中',2]);
      const suits=new Set([...hand,...melds.map(m=>m.tile)].filter(t=>t!==27).map(t=>Math.floor(t/9)));
      if(suits.size===1)factors.push(['清一色',4]);
      if(afterKong)factors.push(['杠上开花',2]);
      const factor=Math.min(32,factors.reduce((n,f)=>n*f[1],1));
      return {factors,factor,points:factor*base};
    }
    kongScore(){
      const add=[0,0,0,0];
      this.players.forEach((p,i)=>p.melds.forEach(m=>{
        if(m.kind==='peng')return;
        if(m.kind==='open'){add[m.from]-=base*3;add[i]+=base*3;}
        else {
          const unit=base*(m.kind==='dark'?2:1);
          all.forEach(j=>{if(j!==i){add[j]-=unit;add[i]+=unit;}});
        }
      }));
      return add;
    }
    finish(winner){
      const w=this.players[winner];
      const calc=w?this.odds(w.hand,w.melds,this.afterKong):{factor:0,factors:[],points:0};
      const kong=w?this.kongScore():[0,0,0,0];
      const delta=all.map(i=>kong[i]+calc.points*(i===winner?3:-1));
      all.forEach(i=>this.players[i].score+=delta[i]);
      this.phase='end';this.event={i:winner,kind:'end'};
      this.result={winner,...calc,kong,delta};
      this.history.unshift({...this.result,round:this.round,score:this.players[0].score});
      this.history.length=Math.min(50,this.history.length);
      return true;
    }
  }
  globalThis.Table=Table;
})();
