"use client";
import {useEffect, useRef, useState} from 'react';
import {byID,installCatalogue,type Product,type MarketEvent,type Order,type Role,type Mode} from './model';

type Reply={error?:string;ok:boolean;events:MarketEvent[];token?:string;role?:Role;items?:Product[]};
const key='rs-market-v1.';
export function save(k:string,value:string){
  try {localStorage.setItem(key+k,value)}catch{}
}
export function read(k:string){
  try{return localStorage.getItem(key+k)||''}catch{return ''}
}
function uuid(){
  return Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
}
async function call(body:object):Promise<Reply>{
  const ctrl=new AbortController();
  const timer=setTimeout(()=>ctrl.abort(),7200);
  try{
    const res=await fetch('/api/market',{method:'POST',body:JSON.stringify(body),cache:'no-store',signal:ctrl.signal,headers:{'Content-Type':'application/json'}});
    if(res.status>=500)throw Error('server');
    const data=await res.json() as Reply;
    if(!data.error&&!Array.isArray(data.events))throw Error('response');
    return data;
  }finally{clearTimeout(timer)}
}
const defaultStation=()=> '收銀台 '+String(1+Math.floor(Math.random()*99)).padStart(2,'0');
export const stationPattern=/^[\u3400-\u9fffA-Za-z0-9][\u3400-\u9fffA-Za-z0-9 _-]{0,17}$/;
export function useMarket(){
  const [station,setStation]=useState('');
  const [mode,setMode]=useState<Mode>('live');
  const [events,setEvents]=useState<MarketEvent[]>([]);
  const [role,setRole]=useState<Role|null>(null);
  const [boot,setBoot]=useState(true);
  const [error,setError]=useState('');
  const [working,setWorking]=useState(false);
  const [online,setOnline]=useState(false);
  const [pending,setPending]=useState<Order|null>(null);
  const [uncertain,setUncertain]=useState(false);
  const [note,notify]=useState<{text:string;bad?:boolean}|null>(null);
  const [cut,setCut]=useState(0);
  const ctx=useRef({device:'',token:'',cursor:0,last:0,generation:0,mode:'live' as Mode});
  const sending=useRef<Order|null>(null);
  const pushed=useRef(false);
  const latest=useRef<MarketEvent[]>([]);
  const loading=useRef(false);
  const toastTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  function toast(text:string,bad=false){
    clearTimeout(toastTimer.current);
    notify({text,bad});
    toastTimer.current=setTimeout(()=>notify(null),bad?4800:2450);
  }
  function rename(name:string){
    if(!stationPattern.test(name.trim()))return false;
    setStation(name.trim());save('station',name.trim());return true;
  }
  function endOrder(){
    sending.current=null;
    setPending(null);setUncertain(false);save('pending','');
  }
  function lock(message=''){
    if(sending.current && !message)return;
    ctx.current.generation++;
    ctx.current.token='';save('token','');save('locked','yes');
    ctx.current.cursor=0;latest.current=[];setEvents([]);setRole(null);setError(message);
    setOnline(false);notify(null);setBoot(false);
  }
  function ingest(rows:MarketEvent[]){
    const c=ctx.current;
    const incoming=rows.filter(e=>e.seq>c.cursor);
    if(incoming.length){
      c.cursor=incoming[incoming.length-1].seq;
      latest.current=latest.current.concat(incoming);
      setEvents(latest.current);
    }
    c.last=Date.now();setOnline(navigator.onLine);
    const item=sending.current;
    if(item){
      const found=latest.current.find(e=>e.id===item.id);
      if(found){
        endOrder();
        const p=byID[found.sku];
        toast((found.kind==='sale'?'已售出 ':'已撤銷 ')+p.name+' · '+(found.remaining===0?'已售罄':'餘 '+found.remaining+' '+p.unit));
      }
    }
  }
  async function login(pin='',target:Mode='live',auto=false){
    if(loading.current)return;
    loading.current=true;setWorking(true);setError('');
    const c=ctx.current;
    try{
      const data=await call({action:'login',device:c.device,token:c.token,pin,mode:target,auto});
      if(!data.token||!data.items||!data.role){
        if(data.error==='slow')setError('嘗試次數過多，請於 5 分鐘後再試。');
        else if(data.error==='incorrect')setError('密碼不正確，請再試。');
        else if(!auto)setError('登入已逾時，請重新輸入密碼。');
        if(data.error==='login')lock(auto?'':'請重新輸入密碼。');
        return;
      }
      installCatalogue(data.items);
      c.generation++; c.token=data.token;c.mode=target;c.cursor=0;
      save('token',c.token);save('mode',target);save('locked','');
      latest.current=[];setEvents([]);setMode(target);setRole(data.role);
      setCut(Number(read('cut.'+target))||0);
      ingest(data.events);
      if(sending.current)setUncertain(true);
    }catch{setError('未能連接市集，請檢查網絡後再試。');setOnline(false)}
    finally{loading.current=false;setWorking(false);setBoot(false)}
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
      if(saved?.device===c.device){
        sending.current=saved;setPending(saved);setUncertain(true);m=saved.mode;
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
    }catch{if(c.generation===gen)setOnline(false)}
    finally{polling.current=false}
  }
  useEffect(()=>{
    if(!role)return;
    const check=()=>{if(Date.now()-ctx.current.last>4800)setOnline(false);void sync()};
    const timer=setInterval(check,750);
    const down=()=>setOnline(false);
    const wake=()=>{if(!document.hidden)check()};
    window.addEventListener('online',check);window.addEventListener('offline',down);
    document.addEventListener('visibilitychange',wake);
    return ()=>{clearInterval(timer);window.removeEventListener('online',check);window.removeEventListener('offline',down);document.removeEventListener('visibilitychange',wake)};
  },[role,mode]);
  async function submit(order:Order){
    const c=ctx.current;
    if(pushed.current || !navigator.onLine || c.mode!==order.mode)return;
    const gen=c.generation;
    pushed.current=true;sending.current=order;setPending(order);save('pending',JSON.stringify(order));setUncertain(false);
    try{
      const r=await call({action:'send',mode:c.mode,device:c.device,token:c.token,since:c.cursor,order});
      if(gen!==c.generation)return;
      if(r.error==='login'){lock('請重新登入以核對交易。');return}
      if(r.error){endOrder();toast('交易未能處理，請核對收銀台設定。',true);return}
      ingest(r.events);
      if(!r.ok && sending.current?.id===order.id){
        endOrder();toast(order.kind==='sale'?'已售罄，今次未有扣貨。':'這筆交易已撤銷或無法撤銷。',true);
      }
    }catch{
      if(sending.current?.id===order.id && c.generation===gen){setUncertain(true);setOnline(false);void sync()}
    }finally{pushed.current=false}
  }
  const lastTap=useRef({sku:'',at:0});
  function act(sku:string,ref:string|null=null){
    const c=ctx.current;
    if(!online || !navigator.onLine || Date.now()-c.last>4800){setOnline(false);void sync();return}
    if(pushed.current || sending.current || loading.current){toast('正在確認上一筆，請稍後再按。',true);return}
    if(!ref && lastTap.current.sku===sku && Date.now()-lastTap.current.at<340)return;
    lastTap.current={sku,at:Date.now()};
    void submit({id:uuid(),sku,ref,kind:ref?'undo':'sale',device:c.device,mode:c.mode,station});
  }
  function next(){
    if(sending.current)return;
    setCut(ctx.current.cursor);save('cut.'+mode,String(ctx.current.cursor));toast('已清空本次小計，銷售紀錄已保留。');
  }
  return {station,rename,role,mode,events,boot,working,error,online,note,login,lock,act,next,cut,toast,pending,uncertain,
    retry:()=>{if(sending.current)void submit(sending.current);else void sync()},resync:sync};
}
