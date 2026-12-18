import catalogue from './products.json';
import type {Product,MarketEvent,Role} from './model';
export type Reply={error?:string;reason?:string;ok:boolean;events:MarketEvent[];token?:string;role?:Role;items?:Product[]};
let address='';
async function endpoint():Promise<string>{
  if(address)return address;
  const resp=await fetch('./service.json',{cache:'no-store',credentials:'omit'});
  if(!resp.ok)throw Error('config');
  const body=await resp.json() as {endpoint:string|null};
  if(!body.endpoint)throw Error('pending');
  if(!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(body.endpoint))throw Error('invalid');
  address=body.endpoint;
  return address;
}
const encode=new TextEncoder();
export async function derive(pin:string){
  const material=await crypto.subtle.importKey('raw',encode.encode(pin),'PBKDF2',false,['deriveBits']);
  const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:encode.encode('RS-Dollars-Market-2026-HK-v2'),iterations:225000},material,256);
  return btoa(String.fromCharCode(...new Uint8Array(bits))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
async function send(body:object){
  const ctrl=new AbortController();
  const timer=setTimeout(()=>ctrl.abort(),18000);
  try{
    const res=await fetch(await endpoint(),{method:'POST',body:JSON.stringify({...body,client:3,mergedA14:true}),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:ctrl.signal,headers:{'Content-Type':'text/plain;charset=utf-8'}});
    if(!res.ok)throw Error('server');
    return await res.json() as Reply & {service?:string;ready?:boolean};
  }finally{clearTimeout(timer)}
}
export async function health(){
  const check=await send({action:'health'});
  return check.service==='rs-market-v2'&&check.ready===true;
}
export async function call(body:Record<string,unknown>):Promise<Reply>{
  const data=await send(body.pin?{...body,pin:await derive(String(body.pin))}:body);
  if(data.error==='unavailable'||data.error==='busy'||(!data.error&&!Array.isArray(data.events)))throw Error('response');
  if(body.action==='login'&&data.token)data.items=catalogue;
  return data;
}
