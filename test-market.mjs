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
const payload=(b)=>mock.doPost({postData:{contents:JSON.stringify({client:3,mergedA14:true,mode:'live',since:0,...b})}});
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
const sku='A14',test=id();
assert(send(staff,sku,null,'practice',test).ok);
assert(send(staff,sku,null,'practice',test).ok);
assert(!send(staff,'A15',null,'practice',test).ok);
assert.equal(sync(admin,'practice').events.length,1);
assert.equal(sync(other,'practice').events[0].station,'');
assert.equal(sync(other,'practice').events[0].remaining,7);
assert(!send(other,sku,test,'practice').ok);
assert(send(admin,sku,test,'practice').ok);
assert(!send(staff,sku,test,'practice').ok);
assert.equal(sync(staff,'practice',1).events[0].remaining,8);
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
assert.equal(events.filter(e=>e.remaining===0).length,50);
assert.equal(events.reduce((a,e)=>a+catalog.find(p=>e.sku===p.id).price,0),15353);
assert.equal(sync(staff,'practice').events.length,2);
assert(!locked);assert(locks>=n+50);
assert(send(admin,sku,events.find(e=>e.sku===sku).id).ok);
assert.equal(sync(staff,'live',n).events[0].remaining,1);
assert(send(staff,sku).ok);
assert(!send(other,sku).ok);
assert.equal(sync(admin,'live',n+2).events.length,0);
cache.clear();
assert.equal(sync(admin).events.length,n+2);
console.log('OK: 50 products, 1071 units, 15353 RS dollars, permissions, locks, sold out, retry, undo, resale, incremental sync, cache loss, separate ledgers. Bytes', Buffer.byteLength(JSON.stringify(Object.fromEntries(props))));

// Stocktake runs against the same locked log, including the prior schema's sales and refunds.
const edit=(user,sku,total,version,key=id(),mode='practice',since=0)=>
  payload({...user,role:'admin',mode,since,action:'send',order:{id:key,mode,sku,total,version,ref:null,kind:'stock',
    device:user.device,station:'管理台 01'}});
assert.equal(payload({action:'health'}).stockEdit,true);
assert.equal(edit(staff,sku,9,2).error,'forbidden');
for(const invalid of [-1,0.5,'2',null,1000000,undefined])assert.equal(edit(admin,sku,invalid,2).error,'invalid');
assert.equal(edit(admin,sku,6,-1).error,'invalid');
assert.equal(edit(admin,sku,8,2).reason,'same');
assert.equal(sync(admin,'practice').events.length,2);
const idStock=id();
const soldOut=edit(admin,sku,0,2,idStock,'practice',2);
assert(soldOut.ok);
const zero=soldOut.events[0];
assert.deepEqual([zero.kind,zero.previous,zero.total,zero.remaining,zero.seq],['stock',8,0,0,3]);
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
assert.equal(edit(admin,sku,7,n+2,id(),'live').reason,'below');
assert(edit(admin,sku,9,n+2,id(),'live').ok);
assert.equal(sync(other,'live',n+2).events[0].remaining,1);
assert(send(staff,sku).ok);
assert(!send(other,sku).ok);
cache.clear();
assert.equal(sync(admin,'live',n+3).events[0].remaining,0);
assert.equal(sync(admin,'practice').events.at(-1).remaining,18);
assert(!locked);
console.log('PASS Admin-only totals, invalid inputs, retries, racing sales and edits, separate modes, restock and refund across multiple tills.');

// Start from the previous ledger and an edited opening stock. No real services involved.
const write=(who,kind,sku,version,extra={},epoch=0,since=version,mode='practice')=>payload({
  ...who,action:'send',mode,since,role:'admin',order:{id:id(),station:'文具管理',device:who.device,
    mode,kind,sku,ref:null,version,epoch,...extra}});
assert(payload({action:'health'}).salesEdit && payload({action:'health'}).salesReset);
assert.equal(write(staff,'sold',sku,8,{sold:1}).error,'forbidden');
assert.equal(write(staff,'reset','*',8).error,'forbidden');
for(const sold of [null,'5',1.2,-1,undefined])assert.equal(write(admin,'sold',sku,8,{sold}).error,'invalid');
assert.equal(write(admin,'sold',sku,8,{sold:19}).reason,'above');
assert.equal(write(admin,'sold',sku,8,{sold:0}).reason,'same');
const correctedSale=id();
assert(write(staff,'sale',sku,8,{id:correctedSale}).ok);
assert.equal(write(admin,'sold',sku,8,{sold:2}).reason,'stale');
const correctionId=id();
const extra=write(admin,'sold',sku,9,{id:correctionId,sold:6});
assert(extra.ok);
assert.deepEqual([extra.events[0].sold,extra.events[0].beforeSold,extra.events[0].remaining],[6,1,12]);
assert(write(admin,'sold',sku,9,{id:correctionId,sold:6}).ok);
assert.equal(write(admin,'sold',sku,9,{id:correctionId,sold:7}).reason,'conflict');
const oneMore=id();
assert(write(other,'sale',sku,10,{id:oneMore}).ok);
const less=write(admin,'sold',sku,11,{sold:4}).events[0];
assert.deepEqual(less.removed,[[11,1],[10,2]]);
assert.equal(less.remaining,14);
assert(!write(other,'undo',sku,12,{ref:oneMore}).ok);
assert(write(staff,'undo',sku,12,{ref:correctedSale}).ok);
assert(!write(staff,'undo',sku,13,{ref:correctedSale}).ok);
assert.equal(write(admin,'stock',sku,13,{total:2}).reason,'below');
assert.equal(write(admin,'stock',sku,13,{total:20}).events[0].remaining,17);
const more=write(admin,'sold',sku,14,{sold:0}).events[0];
assert.deepEqual(more.removed,[[10,3]]);
assert.equal(more.remaining,20);
const oldUnit=id();
assert(write(staff,'sale',sku,15,{id:oldUnit}).ok);
assert.equal(write(admin,'reset','*',15).reason,'stale');
const resetId=id(),newRound=write(admin,'reset','*',16,{id:resetId});
assert(newRound.ok);
assert.deepEqual([newRound.events[0].kind,newRound.events[0].seq,newRound.events[0].totals[sku]],['reset',17,20]);
assert(write(admin,'reset','*',16,{id:resetId}).ok);
assert.equal(sync(admin,'practice').events.length,17);
assert.equal(sync(staff,'practice',16).events[0].totals[sku],20);
assert.equal(write(admin,'reset','*',17,{},17).reason,'empty');
assert.equal(write(staff,'sale',sku,16).reason,'round');
assert.equal(write(staff,'sale',sku,17).reason,'round');
assert.equal(write(admin,'sold',sku,16,{sold:8}).reason,'round');
assert.equal(write(other,'sale',sku,17,{},17).events[0].remaining,19);
assert(!write(admin,'undo',sku,18,{ref:oldUnit},17).ok);
assert.equal(write(admin,'sold',sku,18,{sold:1},17).reason,'same');
assert.equal(write(admin,'sold',sku,18,{sold:0},17).events[0].removed[0][0],18);
assert.equal(write(admin,'sold','A01',17,{sold:26},17,19).events[0].remaining,0);
assert(!write(staff,'sale','A01',20,{},17).ok);
assert(write(admin,'reset','*',20,{},17).ok);
assert.equal(write(staff,'sale','A01',21,{},21).events[0].remaining,25);
assert.equal(write(admin,'stock',sku,21,{total:5},21,22).events[0].remaining,5);
assert.equal(write(admin,'reset','*',23,{},21).events[0].totals[sku],5);
cache.clear();
const replay=sync(admin,'practice').events;
assert.equal(replay.length,24);
assert.deepEqual(replay.filter(e=>e.kind==='reset').map(e=>e.totals[sku]),[20,20,5]);
assert.deepEqual(replay[11].removed,[[11,1],[10,2]]);
assert.equal(sync(admin,'live').events.length,n+4);
assert(!locked);
console.log('PASS Correct sales up/down, masked events, idempotency, reject duplicate undo, conflict guard, independent archives, three resets and old queue rejection.');

// Exercise an actual v2.3 split ledger, then append v2.4 operations to the same
// partially filled storage block. The original rows must remain byte-for-byte intact.
props.clear();cache.clear();
const till=actor(staffPw),manager=actor(adminPw),poolTill=actor(staffPw);
const sendOld=(who,sku,kind,version,more={})=>payload({...who,mergedA14:false,action:'send',order:{
  id:id(),station:'舊收銀台',device:who.device,mode:'live',kind,sku,ref:null,version,...more}});
const cID=id(),sID=id();
assert(sendOld(till,'A14-C','sale',0,{id:cID}).ok);
assert(sendOld(till,'A14-S','sale',0,{id:sID}).ok);
assert(sendOld(manager,'A14-C','sold',1,{sold:0}).ok); // C removed, S still active
assert(sendOld(manager,'A14-C','stock',3,{total:7}).ok);
assert(sendOld(manager,'A14-S','stock',2,{total:4}).ok);
assert(sendOld(manager,'A14-S','sold',5,{sold:2}).ok);
const oldRows=JSON.parse(props.get('L0'));
const merged=sync(manager).events;
assert.deepEqual(merged.map(e=>e.sku),Array(6).fill('A14'));
assert.deepEqual(merged.map(e=>e.remaining),[7,6,7,9,10,9]);
assert.deepEqual(merged[2].removed,[[1,1]]);
assert.deepEqual(merged.slice(3,5).map(e=>[e.previous,e.total]),[[8,10],[10,11]]);
assert.deepEqual([merged[5].beforeSold,merged[5].sold],[1,2]);
assert(!send(till,'A14',cID).ok);
assert(send(till,'A14',null,'live',sID).ok);
assert.equal(sync(manager).events.length,6);
assert(send(till,'A14',sID).ok);
assert(!send(till,'A14',sID).ok);
assert.equal(sync(poolTill,'live',6).events[0].remaining,10);
const postID=id();
assert(send(poolTill,'A14',null,'live',postID).ok);
assert.equal(sync(manager).events.at(-1).remaining,9);
assert.equal(send(till,'A14-C').error,'invalid');
assert.equal(send(till,'A14-S').error,'invalid');
assert.deepEqual(JSON.parse(props.get('L0')).slice(0,6),oldRows);
const trim=write(manager,'sold','A14',8,{sold:0},0,8,'live');
assert.deepEqual(trim.events[0].removed,[[8,1],[6,1]]);
assert.equal(trim.events[0].remaining,11);
assert(!send(poolTill,'A14',postID).ok);
const marker=write(manager,'reset','*',9,{},0,9,'live').events[0];
assert.deepEqual(marker.totals,{A14:11});
assert.equal(write(till,'sale','A14',10,{},10,10,'live').events[0].remaining,10);
assert.equal(write(manager,'stock','A14',11,{total:1},10,11,'live').events[0].remaining,0);
assert(!write(poolTill,'sale','A14',12,{},10,12,'live').ok);
assert.equal(sync(manager,'practice').events.length,0);
assert.deepEqual(JSON.parse(props.get('L0')).slice(0,6),oldRows);
console.log('PASS Pool A14 variant balances, preserve pre-merge row identities and stocktakes, targeted undo, corrections, reset and last unit.');
const legacyRead=(who,since=0)=>payload({...who,mergedA14:false,action:'sync',since});
const oldDisplay=legacyRead(manager).events;
assert(!oldDisplay.some(e=>e.sku==='A14'));
assert.deepEqual(oldDisplay.find(e=>e.kind==='reset').totals,{'A14-C':7,'A14-S':4});
assert.equal(oldDisplay.filter(e=>e.seq===12).reduce((n,e)=>n+e.remaining,0),0);
assert.equal(legacyRead(till,10).events[0].remaining,6);
const nextRound=write(manager,'reset','*',12,{},10,12,'live');
assert.deepEqual(nextRound.events[0].totals,{A14:1});
assert.equal(legacyRead(till,12).events[0].totals['A14-C'],1);
const oldTap=id();
const continued=payload({...till,mergedA14:false,action:'send',since:13,order:{id:oldTap,device:till.device,station:'舊收銀台',mode:'live',sku:'A14-C',ref:null,epoch:13,kind:'sale'}});
assert(continued.ok);
assert.equal(continued.events[0].sku,'A14-C');
assert.equal(sync(manager,'live',13).events[0].remaining,0);
assert(!write(poolTill,'sale','A14',14,{},13,14,'live').ok);
assert(write(manager,'undo','A14',14,{ref:oldTap},13,14,'live').ok);
assert.equal(legacyRead(till,14).events[0].remaining,1);
assert.equal(sync(manager,'live',14).events[0].remaining,1);
console.log('PASS Upgraded and unrefreshed tills share one last unit, one reversal, consistent balances, and the same sequence cursor.');

// Carry-forward is one marker, not a batch of adjustments or a full restock.
props.clear();cache.clear();
assert.equal(payload({action:'health'}).carryStock,true);
const supervisor=actor(adminPw),desk=actor(staffPw),desk2=actor(staffPw);
assert.equal(write(desk,'carry','*',0).error,'forbidden');
assert.equal(write(supervisor,'carry','A01',0).error,'invalid');
assert.equal(write(supervisor,'carry','*',-1,{},0,0).error,'invalid');
assert(write(supervisor,'stock','A01',0,{total:30}).ok);
assert(write(supervisor,'sold','A01',1,{sold:8}).ok);
assert(write(supervisor,'sold','A14',0,{sold:8},0,2).ok);
const prevSale=id();
assert(write(desk,'sale','A02',3,{id:prevSale}).ok);
assert.equal(write(supervisor,'carry','*',3).reason,'stale');
const carryId=id(),carryData={id:carryId,totals:{A01:9999,A14:100}};
const following=write(supervisor,'carry','*',4,carryData);
assert(following.ok);
assert.equal(following.events.length,1);
const boundary=following.events[0];
assert.deepEqual([boundary.seq,boundary.kind,boundary.carry,boundary.totals],[5,'reset',true,{A01:22,A14:0,A02:63}]);
assert(write(supervisor,'carry','*',4,carryData).ok);
assert.equal(write(supervisor,'reset','*',4,{id:carryId}).reason,'conflict');
assert.equal(write(supervisor,'carry','*',4).reason,'round');
assert.equal(write(desk,'sale','A01',4).reason,'round');
assert(!write(desk,'undo','A02',5,{ref:prevSale},5).ok);
assert.deepEqual(sync(desk2,'practice',4).events[0].totals,boundary.totals);
assert.equal(sync(desk,'live').events.length,0);
assert(!write(desk2,'sale','A14',5,{},5).ok);
assert.equal(write(supervisor,'sold','A01',5,{sold:23},5).reason,'above');
const newSaleId=id();
assert.equal(write(desk,'sale','A01',5,{id:newSaleId},5).events[0].remaining,21);
assert.equal(write(desk,'undo','A01',6,{ref:newSaleId},5).events[0].remaining,22);
assert.equal(write(desk2,'sale','A01',7,{},5).events[0].remaining,21);
const refill=write(supervisor,'reset','*',8,{},5);
assert.deepEqual(refill.events[0].totals,boundary.totals);
assert(!refill.events[0].carry);
assert.equal(write(desk,'sale','A01',9,{},9).events[0].remaining,21);
assert.equal(write(supervisor,'stock','A14',9,{total:2},9,10).events[0].previous,0);
assert.equal(write(desk2,'sale','A14',11,{},9).events[0].remaining,1);
assert.deepEqual(write(supervisor,'carry','*',12,{},9).events[0].totals,{A01:21,A02:63,A14:1});
assert.equal(write(desk2,'sale','A14',13,{},13).events[0].remaining,0);
assert(!write(desk,'sale','A14',14,{},13).ok);
assert.equal(write(supervisor,'carry','*',14,{},13).events[0].totals.A14,0);
cache.clear();
const rounds=sync(supervisor,'practice').events.filter(e=>e.kind==='reset');
assert.deepEqual(rounds.map(e=>[e.totals.A01,e.totals.A14,e.totals.A02,!!e.carry]),
  [[22,0,63,true],[22,0,63,false],[21,1,63,true],[21,0,63,true]]);
assert.equal(sync(supervisor,'practice').events.length,15);
assert(!locked);
console.log('PASS Carry after stock edits, sales and corrections, authoritative opening balances, scope, zero stock, retries, races, reversals, reset and replay.');

// Previous releases still see reset-compatible opening balances, including split A14.
assert(sendOld(desk,'A14-C','sale',0).ok);
assert(sendOld(desk2,'A14-S','sale',0).ok);
assert.equal(write(supervisor,'carry','*',2,{},0,2,'live').events[0].totals.A14,6);
assert.deepEqual(legacyRead(desk,2).events[0].totals,{'A14-C':4,'A14-S':2});
assert(sendOld(supervisor,'A14-C','stock',3,{total:7,epoch:3}).reason==='round'); // stale cursor
assert.equal(write(desk,'sale','A14',3,{},3,3,'live').events[0].remaining,5);
assert.equal(write(supervisor,'carry','*',4,{},3,4,'live').events[0].totals.A14,5);
assert.deepEqual(legacyRead(desk,4).events[0].totals,{'A14-C':3,'A14-S':2});
assert.equal(write(desk,'sale','A14',5,{},5,5,'live').events[0].remaining,4);
assert.equal(write(supervisor,'reset','*',6,{},5,6,'live').events[0].totals.A14,5);
assert.deepEqual(legacyRead(desk,6).events[0].totals,{'A14-C':3,'A14-S':2});
console.log('PASS Shared A14 stays consistent when pooled, carried and reset on older iPads.');
