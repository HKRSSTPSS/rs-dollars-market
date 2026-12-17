import { env } from "cloudflare:workers";
import { catalogue,checkOrder,feed,validID,validMode } from "./sales";
import type { Role } from './model';
export const dynamic='force-dynamic';

const respond=(value:object,status=200)=>Response.json(value,{status,headers:{
  "Cache-Control":"private, no-store, max-age=0","X-Content-Type-Options":"nosniff"
}});
const encoder=new TextEncoder();
const hex=(bytes:ArrayBuffer)=>Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
async function sign(base:string,secret:string){
  const key=await crypto.subtle.importKey("raw",encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  return hex(await crypto.subtle.sign("HMAC",key,encoder.encode(base)));
}
function match(a:string,b:string){
  if(!a||!b||a.length!==b.length)return false;
  let difference=0;
  for(let i=0;i<b.length;i++)difference|=a.charCodeAt(i)^b.charCodeAt(i);
  return difference===0;
}
async function roleFor(token:string,device:string,secret:string):Promise<Role|null>{
  const [role,exp,sig]=token.split('.');
  if((role!=='staff'&&role!=='admin')||!(Number(exp)>Date.now()))return null;
  return match(sig,await sign(role+'.'+exp+'.'+device,secret))?role:null;
}
type Secrets={MARKET_SIGN?:string;STAFF_PIN?:string;ADMIN_PIN?:string};
export async function POST(req:Request){
  if(!req.headers.get('content-type')?.startsWith('application/json') ||
      req.headers.get('sec-fetch-site')==='cross-site')return respond({error:'invalid'},403);
  const db=env.DB;
  if(!db)return respond({error:'storage'},503);
  const config=env as Secrets;
  const secret=config.MARKET_SIGN;
  if(!secret)return respond({error:'config'},503);
  const raw=await req.text();
  if(raw.length>2500)return respond({error:'invalid'},400);
  let b;
  try{b=JSON.parse(raw)}catch{return respond({error:'invalid'},400)}
  if(!b||!validID(b.device)||!validMode(b.mode))return respond({error:'invalid'},400);
  const {device,mode}=b;
  let role=await roleFor(typeof b.token==='string'?b.token:'',device,secret);
  let token='';
  if(b.action==='login'){
    const pin=typeof b.pin==='string'?b.pin:'';
    if(pin){
      const ip=req.headers.get('cf-connecting-ip')||"shared";
      const bucket=await sign('login.'+ip,secret);
      const now=Date.now();
      const limit=await db.prepare("SELECT failures,until FROM attempts WHERE bucket=?").bind(bucket).first<{failures:number;until:number}>();
      if(limit && limit.until>now && limit.failures>=15)return respond({error:'slow'},429);
      if(match(pin,config.ADMIN_PIN||'')) role='admin';
      else if(match(pin,config.STAFF_PIN||''))role='staff';
      else{
        await db.prepare(`INSERT INTO attempts(bucket,failures,until) VALUES (?,1,?)
          ON CONFLICT(bucket) DO UPDATE SET failures=CASE WHEN until<=? THEN 1 ELSE failures+1 END,
          until=CASE WHEN until<=? THEN excluded.until ELSE until END`).bind(bucket,now+300000,now,now).run();
        return respond({error:'incorrect'},401);
      }
    }
    if(role){
      const prefix=role+'.'+(Date.now()+16*3600000);
      token=prefix+'.'+await sign(prefix+'.'+device,secret);
    }
  }
  if(!role) return respond({error:'login'},401);
  const since=b.action==='login'?0:b.since;
  if(!Number.isSafeInteger(since)||since<0 || !['login','sync','send'].includes(b.action))return respond({error:'invalid'},400);
  if(b.action==='send' && (!b.order||!checkOrder(b.order)||b.order.mode!==mode||b.order.device!==device))return respond({error:'invalid'},400);
  const result=await feed(db,role,device,mode,since,b.action==='send'?b.order:undefined);
  return respond({...result,...(token?{token,role,items:catalogue}:{})});
}
