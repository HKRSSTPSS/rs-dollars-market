// Node's vm runs the deployed algorithm against isolated, ephemeral Apps Script services.
import {readFileSync} from 'node:fs';
import {randomUUID,createHmac,createHash,randomBytes,pbkdf2Sync} from 'node:crypto';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const read=path=>readFileSync(path,'utf8');
const normal = read('MarketAPI.gs');
const hash=p=>createHash('sha256').update('rs-market-server-v2:'+p).digest('base64url');
const pw=()=>randomBytes(20).toString('hex');
const staffPw=pw(),adminPw=pw();
const source=normal.replace('__STAFF_VERIFIER__',hash(staffPw)).replace('__ADMIN_VERIFIER__',hash(adminPw));
const catalog=JSON.parse(read('products.json'));
const cache=new Map(),props=new Map();
let locked=false,locks=0;
const mock={
 Utilities:{getUuid:randomUUID,DigestAlgorithm:{SHA_256:'sha256'},
   computeDigest:(algo,data)=>createHash(algo).update(data).digest(),
   computeHmacSha256Signature:(s,key)=>createHmac('sha256',key).update(s).digest(),
   base64EncodeWebSafe:b=>Buffer.from(b).toString('base64url')},
 ContentService:{MimeType:{JSON:'application/json'},createTextOutput:s=>({setMimeType:()=>JSON.parse(s)})},
 LockService:{getScriptLock:()=>({tryLock(){assert(!locked);locked=true;locks++;return true},waitLock(){return this.tryLock()},releaseLock(){assert(locked);locked=false}})},
 PropertiesService:{getScriptProperties:()=>({getProperty:k=>props.get(k),getProperties:()=>Object.fromEntries(props),setProperty:(k,v)=>{assert(locked);assert(Buffer.byteLength(v)<9000);props.set(k,v)}})},
 CacheService:{getScriptCache:()=>({get:k=>cache.has(k)?cache.get(k):null,put:(k,v)=>cache.set(k,v)})}
};
vm.createContext(mock);vm.runInContext(source,mock);
const id=()=>randomUUID().replaceAll('-','');
const payload=(b)=>mock.doPost({postData:{contents:JSON.stringify({mode:'live',since:0,...b})}});
const actor=pin=>{
 const device=id();
 const a=payload({device,action:'login',pin});
 assert.equal(a.role,pin===adminPw?'admin':'staff');
 return {device,token:a.token};
};
assert(payload({action:'health'}).ready);
const staff=actor(staffPw),other=actor(staffPw),admin=actor(adminPw);
assert.equal(payload({...staff,token:other.token,action:'sync'}).error,'login');
assert.equal(payload({device:id(),pin:'wrong',action:'login'}).error,'incorrect');
function send(user,sku,ref=null,mode='live',key=id(),since=0){
 return payload({...user,mode,action:'send',since,order:{id:key,mode,sku,device:user.device,
   station:'收銀台 01',kind:ref?'undo':'sale',ref}});
}
const sync=(a,mode='live',since=0)=>payload({...a,mode,action:'sync',since});
const sku='A14-S',test=id();
assert(send(staff,sku,null,'practice',test).ok);
assert(send(staff,sku,null,'practice',test).ok);
assert(!send(staff,'A14-C',null,'practice',test).ok);
assert.equal(sync(admin,'practice').events.length,1);
assert.equal(sync(other,'practice').events[0].station,'');
assert.equal(sync(other,'practice').events[0].remaining,2);
assert(!send(other,sku,test,'practice').ok);
assert(send(admin,sku,test,'practice').ok);
assert(!send(staff,sku,test,'practice').ok);
assert.equal(sync(staff,'practice',1).events[0].remaining,3);
assert.equal(sync(admin).events.length,0);
let n=0;
for(const p of catalog) {
 for(let i=0;i<p.initial;i++) {
  const item=send(i%2?staff:other,p.id,null,'live',id(),n);
  assert(item.ok);assert.equal(item.events.length,1);
  assert.equal(item.events[0].remaining,p.initial-i-1);n++;
 }
 assert(!send(staff,p.id,null,'live',id(),n).ok);
}
assert.equal(n,1071);const events=sync(admin).events;
assert.equal(events.length,n);
assert.equal(events.filter(e=>e.remaining===0).length,51);
assert.equal(events.reduce((a,e)=>a+catalog.find(p=>e.sku===p.id).price,0),15353);
assert.equal(sync(staff,'practice').events.length,2);
assert(!locked);assert(locks>=n+51);
assert(send(admin,sku,events.find(e=>e.sku===sku).id).ok);
assert.equal(sync(staff,'live',n).events[0].remaining,1);
assert(send(staff,sku).ok);
assert(!send(other,sku).ok);
assert.equal(sync(admin,'live',n+2).events.length,0);
cache.clear();
assert.equal(sync(admin).events.length,n+2);
console.log('OK: 51 product variants, 1071 units, 15353 RS dollars, permissions, locks, sold out, retry, undo, resale, incremental sync, cache loss, separate ledgers. Bytes', Buffer.byteLength(JSON.stringify(Object.fromEntries(props))));

// Stocktake runs against the same locked log, including the prior schema's sales and refunds.
const edit=(user,sku,total,version,key=id(),mode='practice',since=0)=>
  payload({...user,role:'admin',mode,since,action:'send',order:{id:key,mode,sku,total,version,ref:null,kind:'stock',
    device:user.device,station:'管理台 01'}});
assert.equal(payload({action:'health'}).stockEdit,true);
assert.equal(edit(staff,sku,9,2).error,'forbidden');
for(const invalid of [-1,0.5,'2',null,1000000,undefined])assert.equal(edit(admin,sku,invalid,2).error,'invalid');
assert.equal(edit(admin,sku,6,-1).error,'invalid');
assert.equal(edit(admin,sku,3,2).reason,'same');
assert.equal(sync(admin,'practice').events.length,2);
const idStock=id();
const soldOut=edit(admin,sku,0,2,idStock,'practice',2);
assert(soldOut.ok);
const zero=soldOut.events[0];
assert.deepEqual([zero.kind,zero.previous,zero.total,zero.remaining,zero.seq],['stock',3,0,0,3]);
assert.equal(sync(staff,'practice',2).events[0].remaining,0);
assert(!send(other,sku,null,'practice').ok);
assert(!send(admin,sku,idStock,'practice').ok);
assert(!send(admin,sku,null,'practice',idStock).ok);
assert(!edit(admin,sku,7,2,idStock).ok);
assert(edit(admin,sku,0,2,idStock).ok);
assert.equal(sync(admin,'practice').events.length,3);
assert(edit(admin,sku,30,3).ok);
assert.equal(edit(admin,sku,5,3).reason,'stale');
const sale=id();
assert(send(staff,sku,null,'practice',sale).ok);
assert.equal(edit(admin,sku,15,4).reason,'stale');
assert.equal(edit(admin,sku,0,5).reason,'below');
assert.equal(send(other,'A01',null,'practice').events.length,6);
const admin2=actor(adminPw);
const restocked=edit(admin2,sku,18,5,id(),'practice',6);
assert(restocked.ok);
assert.equal(restocked.events[0].remaining,17);
assert.equal(restocked.events[0].previous,30);
assert.equal(edit(admin,sku,8,5).reason,'stale');
assert.equal(sync(other,'practice',6).events[0].remaining,17);
assert.equal(sync(admin,'practice',6).events[0].station,'管理台 01');
assert.equal(sync(staff,'practice',6).events[0].station,'');
assert(send(staff,sku,sale,'practice').ok);
assert.equal(sync(other,'practice',7).events[0].remaining,18);
assert(!send(staff,sku,sale,'practice').ok);
assert(edit(admin,sku,0,2,idStock).ok);
assert.equal(sync(admin,'practice').events.length,8);
assert.equal(sync(admin,'live').events.length,n+2);
assert.equal(edit(admin,sku,2,n+2,id(),'live').reason,'below');
assert(edit(admin,sku,4,n+2,id(),'live').ok);
assert.equal(sync(other,'live',n+2).events[0].remaining,1);
assert(send(staff,sku).ok);
assert(!send(other,sku).ok);
cache.clear();
assert.equal(sync(admin,'live',n+3).events[0].remaining,0);
assert.equal(sync(admin,'practice').events.at(-1).remaining,18);
assert(!locked);
console.log('PASS Admin-only totals, invalid inputs, retries, racing sales and edits, separate modes, restock and refund across multiple tills.');
