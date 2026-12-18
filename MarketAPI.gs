// Standalone Apps Script. Add the two private server digests before deploying.
// No permissions to Google Drive, email or spreadsheets are required.
const INITIAL = {"A01":26,"A02":64,"A03":59,"A04":66,"A05":56,"A06":45,"A07":127,"A08":12,"A09":29,"A10":17,"A11":6,"A12":6,"A13":20,"A14-C":5,"A14-S":3,"A15":11,"B01":27,"B02":8,"B03":8,"B04":5,"B05":8,"B06":8,"B07":8,"B08":8,"B09":8,"B10":8,"B11":8,"B12":5,"B13":8,"B14":10,"B15":8,"B16":8,"B17":5,"B18":8,"B19":8,"B20":8,"B21":8,"B22":8,"B23":8,"C01":100,"C02":10,"C03":50,"C04":8,"C05":50,"C06":50,"C07":10,"C08":5,"C09":10,"C10":10,"C11":10,"C12":10};
const STAFF = '__STAFF_VERIFIER__';
const ADMIN = '__ADMIN_VERIFIER__';
const SIZE = 36;
// INITIAL is also the opening balance for archived split-variant transactions.
const CATALOG = Object.assign({},INITIAL,{'A14':INITIAL['A14-C']+INITIAL['A14-S']});
delete CATALOG['A14-C'];
delete CATALOG['A14-S'];
function legacyFolder_(sku){return sku==='A14-C'||sku==='A14-S';}
// Project the two original balances at each transaction, without rewriting stored rows.
// All new A14 events already have a pooled balance. Resets restore the adjusted totals.
function pooledRows_(stored){
  const stock={'A14-C':INITIAL['A14-C'],'A14-S':INITIAL['A14-S']};
  const left=Object.assign({},stock);
  return stored.map(r=>{
    if(kind_(r)==='reset'){
      if(carries_(r))Object.assign(stock,left);
      else Object.assign(left,stock);
      return r;
    }
    const sku=r[1];
    if(!legacyFolder_(sku))return r;
    const other=sku==='A14-C'?'A14-S':'A14-C',combined=r.slice();
    combined[1]='A14';
    left[sku]=r[6];
    combined[6]=left[sku]+left[other];
    if(kind_(r)==='stock'){
      stock[sku]=r[7];
      combined[7]+=stock[other];combined[8]+=stock[other];
    }else if(kind_(r)==='sold'){
      const otherSold=stock[other]-left[other];
      combined[7]+=otherSold;combined[8]+=otherSold;
    }
    return combined;
  });
}
function append_(p,prefix,stored,view,row){
  const block=Math.floor(stored.length/SIZE);
  stored.push(row);
  if(stored!==view)view.push(row);
  p.setProperty(prefix+block,JSON.stringify(stored.slice(block*SIZE)));
}
// Compatibility only for tills still displaying the previous two cards. Feed
// those tabs a split view of each pooled operation until they refresh. The
// authoritative log always has exactly one ID and sequence per operation.
function splitView_(stored,removed){
  const codes=['A14-C','A14-S'],totals=codes.map(k=>INITIAL[k]);
  let left=totals.slice();
  const sources=new Map(),soldAt=new Map(),display=new Map();
  for(let i=0;i<stored.length;i++){
    const r=stored[i],seq=i+1,k=kind_(r),index=codes.indexOf(r[1]);
    if(k==='reset'){
      if(carries_(r)){totals[0]=left[0];totals[1]=left[1];}
      else left=totals.slice();
      continue;
    }
    if(index>=0){
      left[index]=r[6];
      if(k==='stock')totals[index]=r[7];
      if(k==='sale')soldAt.set(r[0],index);
      if(k==='sale'||(k==='sold'&&r[7]>r[8])){
        const units=[0,0];units[index]=k==='sale'?1:r[7]-r[8];sources.set(seq,units);
      }
      continue;
    }
    if(r[1]!=='A14')continue;
    const delta=[0,0],cuts=[[],[]];
    if(k==='undo')delta[soldAt.get(r[5])]=-1;
    else if(k==='stock'){
      const diff=r[7]-r[8];
      delta[0]=Math.max(diff,-left[0]);delta[1]=diff-delta[0];
    }else if(k==='sold'&&r[7]<r[8]){
      for(const [src,n] of removed.get(seq)){
        const units=sources.get(src);
        let rest=n;
        for(let j=1;j>=0&&rest;j--){
          const take=Math.min(units[j],rest);
          if(take)cuts[j].push([src,take]);
          delta[j]-=take;units[j]-=take;rest-=take;
        }
      }
    }else{
      const n=k==='sale'?1:r[7]-r[8];
      delta[0]=Math.min(n,left[0]);delta[1]=n-delta[0];
      sources.set(seq,delta.slice());
      if(k==='sale')soldAt.set(r[0],delta[0]?0:1);
    }
    const parts=[];
    for(let j=0;j<2;j++){
      if(!delta[j])continue;
      const part=r.slice();part[1]=codes[j];
      if(parts.length)part[0]+='-part';
      if(k==='stock'||k==='sold'){
        part[8]=k==='stock'?totals[j]:totals[j]-left[j];
        part[7]=part[8]+delta[j];
      }
      if(k==='stock')totals[j]+=delta[j];
      left[j]+=k==='stock'?delta[j]:-delta[j];part[6]=left[j];
      parts.push({row:part,removed:cuts[j].length?cuts[j]:undefined});
    }
    display.set(seq,parts);
  }
  return display;
}
function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
function doGet() {
  return json_({service:'rs-market-v2',stockEdit:true,salesEdit:true,salesReset:true,carryStock:true,mergedA14:true,ready:STAFF.length===43 && ADMIN.length===43});
}
// Original sale and undo rows have 7 fields. Inventory totals use 10 fields.
// Sales corrections carry a distinct tag and remain a single atomic log append.
function kind_(r) {
  return r[10]==='reset'?'reset':r[10]==='sold'?'sold':r.length===10?'stock':r[5]?'undo':'sale';
}
// One locked boundary row closes the old round. Derive openings from immutable
// server balances, never from a client snapshot. Old iPads already handle
// reset events with per-item totals, including an explicit zero.
function carries_(r){return r[10]==='reset'&&r[11]==='carry';}
function trackStock_(state,r){
  const k=kind_(r);
  if(k==='reset'){
    if(carries_(r))Object.assign(state.totals,state.left);
    state.left={};
  }else{
    if(k==='stock')state.totals[r[1]]=r[7];
    state.left[r[1]]=r[6];
  }
}
function balance_(rows,sku,initial,epoch,justSelling){
  // Most taps only need the latest confirmed balance of this SKU.
  if(justSelling){
    for(let i=rows.length-1;i>=epoch;i--){
      if(rows[i][1]===sku)return {qty:rows[i][6]};
    }
  }
  const state={totals:{},left:{}};
  let version=epoch;
  for(let i=0;i<rows.length;i++){
    const r=rows[i];
    if(r[1]!==sku && r[1]!=='*')continue;
    trackStock_(state,r);
    if(i>=epoch&&r[1]===sku)version=i+1;
  }
  const total=state.totals[sku]===undefined?initial:state.totals[sku];
  return {total:total,qty:state.left[sku]===undefined?total:state.left[sku],version:version};
}
// A reduction cancels the most recent active units, including any manual additions.
// Replay only for a correction or targeted undo. A manual batch takes constant space.
function reconciled_(rows) {
  const stacks=new Map(),byId=new Map(),removed=new Map();
  for(let i=0;i<rows.length;i++) {
    const r=rows[i],kind=kind_(r),seq=i+1;
    if(kind==='reset'){stacks.clear();byId.clear();continue;}
    if(kind==='stock')continue;
    if(kind==='undo'){
      const orig=byId.get(r[5]);
      if(orig)orig.units=0;
      continue;
    }
    if(!stacks.has(r[1]))stacks.set(r[1],[]);
    const stack=stacks.get(r[1]),delta=kind==='sold'?r[7]-r[8]:1;
    if(delta>0){
      const item={seq:seq,units:delta};
      stack.push(item);
      // Share the same unit object. Historical reductions still affect only
      // their own variant. Pooled reductions can consume either variant.
      if(legacyFolder_(r[1])){
        if(!stacks.has('A14'))stacks.set('A14',[]);
        stacks.get('A14').push(item);
      }
      if(kind==='sale')byId.set(r[0],item);
    }else{
      let needed=-delta;
      const changes=[];
      while(needed>0){
        const last=stack[stack.length-1];
        if(!last)throw Error('Invalid ledger balance');
        const take=Math.min(last.units,needed);
        if(take)changes.push([last.seq,take]);
        last.units-=take;needed-=take;
        if(!last.units)stack.pop();
      }
      removed.set(seq,changes);
    }
  }
  return {byId:byId,removed:removed};
}
function b64_(bytes) {return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/,'');}
function sign_(s,key) {return b64_(Utilities.computeHmacSha256Signature(s,key));}
function auth_(b,p,c) {
  let key=c.get('k');
  if(!key) {
    key=p.getProperty('key');
    if(!key) {
      const l=LockService.getScriptLock();
      l.waitLock(9000);
      try {
        key=p.getProperty('key');
        if(!key){key=Utilities.getUuid()+Utilities.getUuid();p.setProperty('key',key);}
      } finally {l.releaseLock();}
    }
    c.put('k',key,1800);
  }
  let role='';
  if(b.action==='login' && b.pin) {
    if(Number(c.get('tries')||0)>=35)return {error:'slow'};
    const digest=b64_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,'rs-market-server-v2:'+String(b.pin)));
    role=digest===ADMIN?'admin':digest===STAFF?'staff':'';
    if(!role) {c.put('tries',String(Number(c.get('tries')||0)+1),60);return {error:'incorrect'};}
  } else {
    const s=String(b.token||'').split('.');
    if(s.length!==3 || !['staff','admin'].includes(s[0]) || !(Number(s[1])>Date.now()) ||
      sign_(s[0]+'.'+s[1]+'.'+b.device,key)!==s[2])return {error:'login'};
    role=s[0];
  }
  const head=role+'.'+(Date.now()+57600000);
  return {role:role,token:head+'.'+sign_(head+'.'+b.device,key)};
}
function doPost(e) {
  try {
    const raw=e.postData.contents;
    if(raw.length>2800)return json_({error:'invalid'});
    const b=JSON.parse(raw);
    if(b.action==='health')return doGet();
    if(!['live','practice'].includes(b.mode)||!['login','sync','send'].includes(b.action)||
       !/^[a-f0-9]{32}$/.test(b.device)||typeof b.device!=='string')return json_({error:'invalid'});
    const p=PropertiesService.getScriptProperties(), c=CacheService.getScriptCache();
    const a=auth_(b,p,c);
    if(a.error)return json_(a);
    const since=b.action==='login'?0:b.since;
    const prefix=b.mode==='live'?'L':'P';
    if(!Number.isSafeInteger(since)||since<0)return json_({error:'invalid'});
    if(b.action==='sync'&&c.get(prefix)===String(since))return json_({ok:true,events:[]});
    const lock=b.action==='send'?LockService.getScriptLock():null;
    if(lock&&!lock.tryLock(10000))return json_({error:'busy'});
    let rows=[],stored=[],compat=false,ok=true,reason;
    try {
      const props=p.getProperties();
      for(let i=0;props[prefix+i];i++)stored.push(...JSON.parse(props[prefix+i]));
      compat=b.mergedA14!==true && stored.some(r=>r[1]==='A14');
      const merged=b.mergedA14===true||compat;
      const catalog=merged?CATALOG:INITIAL;
      rows=merged?pooledRows_(stored):stored;
      if(since>rows.length)return json_({error:'login'});
      // The last reset sequence identifies the active round. Older queued operations
      // cannot be applied to this round, even after a reload with a fresh cursor.
      let epoch=0;
      for(let i=rows.length-1;i>=0;i--)if(kind_(rows[i])==='reset'){epoch=i+1;break;}
      if(epoch && b.client!==3)return json_({error:'login'});
      if(lock) {
        const o=b.order;
        if(compat&&o&&legacyFolder_(o.sku)){
          // Old per-variant stock and sales totals must never replace a shared total.
          if(o.kind!=='sale'&&o.kind!=='undo')return json_({error:'invalid'});
          o.sku='A14';
        }
        const carry=!!o && o.kind==='carry';
        const boundary=carry || (!!o && o.kind==='reset');
        if(!o || o.device!==b.device || b.mode!==o.mode || typeof o.sku!=='string' ||
          (boundary?o.sku!=='*':!Object.prototype.hasOwnProperty.call(catalog,o.sku)) || typeof o.id!=='string' ||
          !/^[0-9a-f]{32}$/.test(o.id) || typeof o.station!=='string' ||
          !/^[\u3400-\u9fffA-Za-z0-9][\u3400-\u9fffA-Za-z0-9 _-]{0,17}$/.test(o.station) ||
          !(['sale','stock','sold','reset','carry'].includes(o.kind)?o.ref===null:o.kind==='undo'&&typeof o.ref==='string'&&/^[a-f0-9]{32}$/.test(o.ref)))
          return json_({error:'invalid'});
        const correction=o.kind==='sold',edit=o.kind==='stock'||correction;
        const value=correction?o.sold:o.total;
        if((edit||boundary) && a.role!=='admin')return json_({error:'forbidden'});
        if(edit && (!Number.isSafeInteger(value)||value<0||value>999999||
            !Number.isSafeInteger(o.version)||o.version<0))return json_({error:'invalid'});
        if(boundary && (!Number.isSafeInteger(o.version)||o.version<0))return json_({error:'invalid'});
        const dup=rows.find(r=>r[0]===o.id);
        if(dup) {
          ok=dup[1]===o.sku && dup[4]===b.device && dup[5]===o.ref && (carries_(dup)?'carry':kind_(dup))===o.kind &&
             (!edit || (dup[7]===value && dup[9]===o.version)) && (!boundary || dup[9]===o.version);
          if(!ok)reason='conflict';
        }else if((o.epoch===undefined?0:o.epoch)!==epoch || since<epoch){
          ok=false;reason='round';
        }else if(boundary){
          if(b.client!==3 || o.version!==rows.length || since!==o.version){ok=false;reason='stale';}
          else if(!carry&&!rows.slice(epoch).some(r=>kind_(r)==='sale'||kind_(r)==='sold')){ok=false;reason='empty';}
          else {
            const marker=[o.id,'*',Date.now(),o.station,b.device,null,0,null,null,o.version,'reset'];
            if(carry)marker.push('carry');
            append_(p,prefix,stored,rows,marker);
          }
        }else {
          const {total,qty,version}=balance_(rows,o.sku,catalog[o.sku],epoch,o.kind==='sale');
          const sold=edit?total-qty:0;
          if(edit){
            if(o.version!==version)reason='stale';
            else if(correction && value>total)reason='above';
            else if(!correction && value<sold)reason='below';
            else if(value===(correction?sold:total))reason='same';
            ok=!reason;
          }else if(o.ref) {
            const orig=rows.find((r,i)=>i>=epoch&&r[0]===o.ref);
            ok=!!orig && orig.length===7 && orig[1]===o.sku && orig[5]===null && (orig[4]===b.device||a.role==='admin') &&
                qty<total && reconciled_(stored).byId.get(o.ref).units===1;
          }else ok=qty>0;
          if(ok) {
            const balance=correction?total-value:edit?value-sold:qty+(o.ref?1:-1);
            const row=[o.id,o.sku,Date.now(),o.station,b.device,o.ref,balance];
            if(edit)row.push(value,correction?sold:total,version);
            if(correction)row.push('sold');
            append_(p,prefix,stored,rows,row);
          }
        }
        c.put(prefix,String(rows.length),8);
      }
    } finally {if(lock)lock.releaseLock();}
    const source=compat?stored:rows;
    const needCuts=(compat?stored:source.slice(since)).some(r=>kind_(r)==='sold'&&r[7]<r[8]);
    const removals=needCuts?reconciled_(stored).removed:new Map();
    const split=compat?splitView_(stored,removals):null;
    const state={totals:{},left:{}},out=[];
    const includeOpening=source.slice(since).some(r=>kind_(r)==='reset');
    const start=includeOpening?0:since;
    for(let i=start;i<source.length;i++){
      const seq=i+1;
      for(const part of (split&&split.get(seq))||[{row:source[i],removed:removals.get(seq)}]){
        const r=part.row,kind=kind_(r);
        if(includeOpening)trackStock_(state,r);
        if(i<since)continue;
        const mine=r[4]===b.device,full=mine||a.role==='admin';
        const event={seq:seq,id:full?r[0]:'change-'+seq,sku:r[1],kind:kind,at:full?r[2]:0,
          station:full?r[3]:'',mine:mine,ref:r[5],remaining:r[6]};
        if(kind==='reset'){
          event.totals=Object.assign({},state.totals);
          if(carries_(r))event.carry=true;
          event.at=r[2];
        }
        if(kind==='stock'){event.total=r[7];event.previous=r[8];}
        if(kind==='sold'){
          event.sold=r[7];event.beforeSold=r[8];event.removed=part.removed;
        }
        out.push(event);
      }
    }
    return json_(Object.assign({ok:ok,events:out,reason:reason},b.action==='login'?a:{}));
  }catch(err){return json_({error:'unavailable'});}
}
