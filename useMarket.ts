"use client";
import {useEffect,useRef,useState} from 'react';
import {byID,installCatalogue,currentRound,type MarketEvent,type Order,type Role,type Mode,type RoundAction} from './model';
import {call} from './api';
const key='rs-market-2627-v2.';
export function save(k:string,value:string){
  try{localStorage.setItem(key+k,value);return true}catch{return false}
}
export function read(k:string){
  try{return localStorage.getItem(key+k)||''}catch{return ''}
}
function uuid(){
  return Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
}
const defaultStation=()=> '收銀台 '+String(1+Math.floor(Math.random()*99)).padStart(2,'0');
export const stationPattern=/^[\u3400-\u9fffA-Za-z0-9][\u3400-\u9fffA-Za-z0-9 _-]{0,17}$/;
const MAX_SENDING=3;
export function useMarket(){
  const [station,setStation]=useState('');
  const [mode,setMode]=useState<Mode>('live');
  const [events,setEvents]=useState<MarketEvent[]>([]);
  const [role,setRole]=useState<Role|null>(null);
  const [boot,setBoot]=useState(true);
  const [error,setError]=useState('');
  const [working,setWorking]=useState(false);
  const [online,setOnline]=useState(false);
  const [orders,setOrders]=useState<Order[]>([]);
  const [uncertain,setUncertain]=useState(false);
  const [issue,setIssue]=useState('');
  const [note,notify]=useState<{text:string;bad?:boolean}|null>(null);
  const [cut,setCut]=useState(0);
  const ctx=useRef({device:'',token:'',cursor:0,epoch:0,last:0,generation:0,mode:'live' as Mode});
  const queue=useRef<Order[]>([]);
  const active=useRef(new Set<string>());
  const stalled=useRef(false);
  const latest=useRef<MarketEvent[]>([]);
  const loading=useRef(false);
  const toastTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  function toast(text:string,bad=false){
    clearTimeout(toastTimer.current);
    notify({text,bad});
    toastTimer.current=setTimeout(()=>notify(null),bad?4800:2100);
  }
  function rename(name:string){
    if(!stationPattern.test(name.trim()))return false;
    setStation(name.trim());save('station',name.trim());return true;
  }
  function hold(value:boolean){
    stalled.current=value;setUncertain(value);
  }
  // Persist the whole outstanding receipt. A sale always keeps the same ID on replay.
  function replace(list:Order[],newTap=false){
    const stored=save('pending',list.length?JSON.stringify(list):'');
    if(newTap&&!stored){setIssue('未能在此裝置暫存，今次操作未有送出。請檢查 Safari 儲存空間。');return false}
    queue.current=list;setOrders(list);
    if(!list.length)hold(false);
    return true;
  }
  function lock(message=''){
    if(queue.current.length&&!message)return;
    ctx.current.generation++;
    active.current.clear();
    if(queue.current.length)hold(true);
    ctx.current.token='';save('token','');save('locked','yes');
    ctx.current.cursor=0;ctx.current.epoch=0;latest.current=[];setEvents([]);setRole(null);setError(message);
    setOnline(false);notify(null);setBoot(false);
  }
  function ingest(rows:MarketEvent[]){
    const c=ctx.current;
    const incoming=rows.filter(e=>e.seq>c.cursor);
    const reset=incoming.filter(e=>e.kind==='reset').at(-1);
    const priorCursor=c.cursor;
    if(reset)c.epoch=reset.seq;
    if(incoming.length){
      c.cursor=incoming[incoming.length-1].seq;
      latest.current=latest.current.concat(incoming);
      setEvents(latest.current);
    }
    c.last=Date.now();setOnline(navigator.onLine);
    // Any response, including a background poll, may acknowledge several taps at once.
    if(queue.current.length&&incoming.length){
      const confirmed=new Set(incoming.filter(e=>e.mine).map(e=>e.id));
      const remaining=queue.current.filter(o=>!confirmed.has(o.id));
      if(remaining.length!==queue.current.length){
        const match=queue.current.filter(o=>confirmed.has(o.id)).at(-1)!;
        replace(remaining);
        if(!remaining.length){
          if(match.kind==='carry')toast('已開啟下一輪，開市庫存已承接上輪餘量。');
          else if(match.kind==='reset')toast('銷售分析已重置，餘量已回復至總庫存。');
          else if(match.kind==='sale')toast('已確認售出 · 請核對小計');
          else if(match.kind==='sold')toast(match.sku+' 累計售出已更正為 '+match.sold+' 件');
          else if(match.kind==='stock')toast(match.sku+' 總庫存已更新至 '+match.total+' 件');
          else toast('已撤銷 '+byID[match.sku].name+' · 已補回 1 件，扣回 '+byID[match.sku].price+' 卍');
        }
      }
    }
    if(reset){
      const currentOrders=queue.current.filter(o=>(o.epoch??0)===c.epoch);
      if(currentOrders.length!==queue.current.length){
        replace(currentOrders);
        setIssue('已開始新一輪，上一輪未確認的操作不會帶到本輪。請核對紀錄。');
      }else if(priorCursor && !reset.mine){
        toast(reset.carry?'已開啟下一輪，餘量不變，小計已歸零。':'管理員已重置銷售分析，庫存及小計已更新。');
      }
    }
  }
  async function login(pin='',target:Mode='live',auto=false){
    if(loading.current||queue.current.some(o=>o.mode!==target))return;
    loading.current=true;setWorking(true);setError('');
    const c=ctx.current;
    const gen=c.generation;
    try{
      const data=await call({action:'login',device:c.device,token:c.token,pin,mode:target,auto});
      if(gen!==c.generation)return;
      if(!data.token||!data.items||!data.role){
        if(data.error==='slow')setError('嘗試次數過多，請於 1 分鐘後再試。');
        else if(data.error==='incorrect')setError('密碼不正確，請再試。');
        else if(!auto)setError('登入已逾時，請重新輸入密碼。');
        if(data.error==='login')lock(auto?'':'請重新輸入密碼。');
        return;
      }
      installCatalogue(data.items);
      c.generation++;c.token=data.token;c.mode=target;c.cursor=0;c.epoch=0;
      save('token',c.token);save('mode',target);save('locked','');
      latest.current=[];setEvents([]);setMode(target);setRole(data.role);
      setCut(Number(read('cut.'+target))||0);
      ingest(data.events);
      if(queue.current.length)hold(true);
    }catch{
      setError('未能連接 Google 庫存，請切換網絡後再試。');setOnline(false);
      if(c.token&&!auto)toast('連接失敗，未有切換模式。',true)
    }finally{loading.current=false;setWorking(false);setBoot(false)}
  }
  const once=useRef(false);
  useEffect(()=>{
    if(once.current)return;
    once.current=true;
    const c=ctx.current;
    c.device=read('device')||uuid();save('device',c.device);
    c.token=read('token');
    rename(read('station')||defaultStation());
    let m:Mode=read('mode')==='practice'?'practice':'live';
    try{
      const saved=JSON.parse(read('pending'));
      const list:Order[]=(Array.isArray(saved)?saved:[saved]).filter(o=>o?.device===c.device&&['live','practice'].includes(o.mode));
      if(list.length){
        // Reuse the original request ID when a pre-merge tap or undo needs a retry.
        // A one-variant stocktake is not a valid total for the combined item.
        const restored:Order[]=[];
        for(const o of list){
          if(o.sku==='A14-C'||o.sku==='A14-S'){
            if(o.kind==='stock'||o.kind==='sold'){
              setIssue('A14 已合併。舊款式的待確認修改不會重送，請核對紐扣文件夾的總庫存及銷量。');
              continue;
            }
            o.sku='A14';
          }
          restored.push(o);
        }
        replace(restored);hold(restored.length>0);m=list[0].mode;
      }
    }catch{}
    setMode(m);
    if(read('locked')||!c.token){setBoot(false);return}
    void login('',m,true);
  },[]);
  const polling=useRef(false);
  async function sync(){
    const c=ctx.current;
    if(polling.current||!c.token||document.hidden)return;
    if(!navigator.onLine){setOnline(false);return}
    const gen=c.generation;
    polling.current=true;
    try{
      const r=await call({action:'sync',mode:c.mode,device:c.device,token:c.token,since:c.cursor});
      if(gen!==c.generation)return;
      if(r.error){lock('登入已逾時，請重新輸入密碼。');return}
      ingest(r.events);
    }catch{if(c.generation===gen && Date.now()-c.last>6000)setOnline(false)}
    finally{polling.current=false}
  }
  useEffect(()=>{
    if(!role)return;
    const check=()=>{
      const age=Date.now()-ctx.current.last;
      if(age>12000)setOnline(false);
      // Each write already brings back changes made by all other stations.
      if(!active.current.size||age>1700)void sync();
      if(!stalled.current)pump();
    };
    const timer=setInterval(check,1000);
    const down=()=>{setOnline(false);if(queue.current.length)hold(true)};
    const wake=()=>{if(!document.hidden)check()};
    window.addEventListener('online',check);window.addEventListener('offline',down);
    document.addEventListener('visibilitychange',wake);
    return ()=>{clearInterval(timer);window.removeEventListener('online',check);window.removeEventListener('offline',down);document.removeEventListener('visibilitychange',wake)};
  },[role,mode]);
  function pump(){
    const c=ctx.current;
    if(!c.token||loading.current||!navigator.onLine||stalled.current||Date.now()-c.last>12000)return;
    for(const order of queue.current){
      if(active.current.size>=MAX_SENDING)break;
      if(order.mode!==c.mode||active.current.has(order.id))continue;
      active.current.add(order.id);void submit(order);
    }
  }
  async function submit(order:Order){
    const c=ctx.current,gen=c.generation;
    const pending=()=>queue.current.some(x=>x.id===order.id);
    try{
      const r=await call({action:'send',mode:c.mode,device:c.device,token:c.token,since:c.cursor,order});
      if(gen!==c.generation)return;
      if(r.error==='login'){lock('請重新登入以核對交易。');return}
      if(!r.error)ingest(r.events);
      if(!pending())return;
      if(r.ok){hold(true);void sync();return}
      const p=byID[order.sku];
      replace(queue.current.filter(o=>o.id!==order.id));
      notify(null);
      if(order.kind==='carry'){
        setIssue(r.reason==='stale'?'交易或庫存有變，未有開啟下一輪。請核對最新餘量後再試。':
          r.error==='forbidden'?'只有管理員可以開啟下一輪。':'未能開啟下一輪，請核對紀錄。');
        return;
      }
      if(order.kind==='reset'){
        setIssue(r.reason==='stale'?'交易紀錄有變，未有重置。請核對後再試。':
          r.reason==='empty'?'本輪未有銷售紀錄，無須重置。':'未能重置銷售分析，請核對紀錄。');
        return;
      }
      const msg=order.kind==='sold'?
        r.reason==='stale'?'數量有變，未有儲存。請核對最新銷量後再修改。':
        r.reason==='above'?'售出件數不能多於總庫存，未有儲存。':
        r.reason==='same'?'銷量相同，無須修改。':
        r.error==='forbidden'?'只有管理員可以更正銷量。':'未能更正銷量，請核對交易紀錄。':
        order.kind==='stock'?
        r.reason==='stale'?'庫存有變，未有儲存。請核對最新數量後再修改。':
        r.reason==='below'?'總庫存不能少於已售件數，未有儲存。':
        r.reason==='same'?'總庫存相同，無須修改。':
        r.error==='forbidden'?'只有管理員可以修改庫存。':'未能修改總庫存，請核對紀錄。':
        r.error||r.reason==='conflict'?'未能處理，請核對紀錄':order.kind==='sale'?'已售罄，未有扣貨，請勿交貨':'未能撤銷，請核對紀錄';
      setIssue(prev=>(prev?prev+' ／ ':'')+p.id+' '+p.name+' · '+msg);
    }catch{
      if(pending()&&c.generation===gen){hold(true);setOnline(false);void sync()}
    }finally{
      if(gen===c.generation){active.current.delete(order.id);pump()}
    }
  }
  const lastTap=useRef({sku:'',at:0});
  function act(sku:string,ref:string|null=null){
    const c=ctx.current;
    if(!online||!navigator.onLine||Date.now()-c.last>12000){setOnline(false);void sync();return}
    if(loading.current||stalled.current||!c.token||issue||!byID[sku])return;
    if(ref&&queue.current.length||queue.current.some(o=>o.kind!=='sale'))return;
    if(!ref){
      const now=Date.now();
      if(lastTap.current.sku===sku&&now-lastTap.current.at<115)return;
      let stock=byID[sku].initial;
      for(let i=latest.current.length-1;i>=0;i--){
        const e=latest.current[i];
        if(e.kind==='reset'){stock=e.totals?.[sku]??stock;break}
        if(e.sku===sku){stock=e.remaining;break}
      }
      if(stock<=queue.current.filter(o=>o.sku===sku).length)return;
      lastTap.current={sku,at:now};
    }
    const order:Order={id:uuid(),epoch:c.epoch,sku,ref,kind:ref?'undo':'sale',device:c.device,mode:c.mode,station};
    if(!replace([...queue.current,order],true))return;
    notify(null);pump();
  }
  function adjust(sku:string,value:number,version:number,kind:'stock'|'sold'='stock'){
    const c=ctx.current;
    if(role!=='admin'||!online||!navigator.onLine||Date.now()-c.last>12000||!c.token||
       loading.current||stalled.current||queue.current.length||issue||!byID[sku]||
       !Number.isSafeInteger(value)||value<0||value>999999)return false;
    const order:Order={id:uuid(),epoch:c.epoch,sku,kind,...(kind==='sold'?{sold:value}:{total:value}),version,ref:null,device:c.device,mode:c.mode,station};
    if(!replace([order],true))return false;
    notify(null);pump();return true;
  }
  function changeRound(version:number,kind:RoundAction){
    const c=ctx.current;
    if(role!=='admin'||!online||!navigator.onLine||Date.now()-c.last>12000||!c.token||
       loading.current||stalled.current||queue.current.length||issue||version!==c.cursor)return false;
    const order:Order={id:uuid(),epoch:c.epoch,sku:'*',kind,version,ref:null,device:c.device,mode:c.mode,station};
    if(!replace([order],true))return false;
    notify(null);pump();return true;
  }
  function next(){
    if(queue.current.length||issue||!online)return;
    setCut(ctx.current.cursor);save('cut.'+mode,String(ctx.current.cursor));toast('已清空本次小計，銷售紀錄已保留。');
  }
  return {station,rename,role,mode,events:currentRound(events),history:events,changeRound,boot,working,error,online,note,login,lock,act,adjust,next,cut,toast,
    orders,pending:orders[0]||null,uncertain,issue,dismiss:()=>setIssue(''),
    retry:()=>{if(queue.current.length&&navigator.onLine&&Date.now()-ctx.current.last<=12000){hold(false);pump()}else void sync()},
    resync:sync};
}
