// Standalone Apps Script. Add the two private server digests before deploying.
// No permissions to Google Drive, email or spreadsheets are required.
const INITIAL = {"A01":26,"A02":64,"A03":59,"A04":66,"A05":56,"A06":45,"A07":127,"A08":12,"A09":29,"A10":17,"A11":6,"A12":6,"A13":20,"A14-C":5,"A14-S":3,"A15":11,"B01":27,"B02":8,"B03":8,"B04":5,"B05":8,"B06":8,"B07":8,"B08":8,"B09":8,"B10":8,"B11":8,"B12":5,"B13":8,"B14":10,"B15":8,"B16":8,"B17":5,"B18":8,"B19":8,"B20":8,"B21":8,"B22":8,"B23":8,"C01":100,"C02":10,"C03":50,"C04":8,"C05":50,"C06":50,"C07":10,"C08":5,"C09":10,"C10":10,"C11":10,"C12":10};
const STAFF = '__STAFF_VERIFIER__';
const ADMIN = '__ADMIN_VERIFIER__';
const SIZE = 36;
function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
function doGet() {
  return json_({service:'rs-market-v2',stockEdit:true,salesEdit:true,salesReset:true,ready:STAFF.length===43 && ADMIN.length===43});
}
// Original sale and undo rows have 7 fields. Inventory totals use 10 fields.
// Sales corrections carry a distinct tag and remain a single atomic log append.
function kind_(r) {
  return r[10]==='reset'?'reset':r[10]==='sold'?'sold':r.length===10?'stock':r[5]?'undo':'sale';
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
    let rows=[],ok=true,reason;
    try {
      const props=p.getProperties();
      for(let i=0;props[prefix+i];i++)rows=rows.concat(JSON.parse(props[prefix+i]));
      if(since>rows.length)return json_({error:'login'});
      // The last reset sequence identifies the active round. Older queued operations
      // cannot be applied to this round, even after a reload with a fresh cursor.
      let epoch=0;
      for(let i=rows.length-1;i>=0;i--)if(kind_(rows[i])==='reset'){epoch=i+1;break;}
      if(epoch && b.client!==3)return json_({error:'login'});
      if(lock) {
        const o=b.order;
        const reset=!!o && o.kind==='reset';
        if(!o || o.device!==b.device || b.mode!==o.mode || typeof o.sku!=='string' ||
          (reset?o.sku!=='*':!Object.prototype.hasOwnProperty.call(INITIAL,o.sku)) || typeof o.id!=='string' ||
          !/^[0-9a-f]{32}$/.test(o.id) || typeof o.station!=='string' ||
          !/^[\u3400-\u9fffA-Za-z0-9][\u3400-\u9fffA-Za-z0-9 _-]{0,17}$/.test(o.station) ||
          !(['sale','stock','sold','reset'].includes(o.kind)?o.ref===null:o.kind==='undo'&&typeof o.ref==='string'&&/^[a-f0-9]{32}$/.test(o.ref)))
          return json_({error:'invalid'});
        const correction=o.kind==='sold',edit=o.kind==='stock'||correction;
        const value=correction?o.sold:o.total;
        if((edit||reset) && a.role!=='admin')return json_({error:'forbidden'});
        if(edit && (!Number.isSafeInteger(value)||value<0||value>999999||
            !Number.isSafeInteger(o.version)||o.version<0))return json_({error:'invalid'});
        if(reset && (!Number.isSafeInteger(o.version)||o.version<0))return json_({error:'invalid'});
        const dup=rows.find(r=>r[0]===o.id);
        if(dup) {
          ok=dup[1]===o.sku && dup[4]===b.device && dup[5]===o.ref && kind_(dup)===o.kind &&
             (!edit || (dup[7]===value && dup[9]===o.version)) && (!reset || dup[9]===o.version);
          if(!ok)reason='conflict';
        }else if((o.epoch===undefined?0:o.epoch)!==epoch || since<epoch){
          ok=false;reason='round';
        }else if(reset){
          if(b.client!==3 || o.version!==rows.length || since!==o.version){ok=false;reason='stale';}
          else if(!rows.slice(epoch).some(r=>kind_(r)==='sale'||kind_(r)==='sold')){ok=false;reason='empty';}
          else {
            const block=Math.floor(rows.length/SIZE);
            rows.push([o.id,'*',Date.now(),o.station,b.device,null,0,null,null,o.version,'reset']);
            p.setProperty(prefix+block,JSON.stringify(rows.slice(block*SIZE)));
          }
        }else {
          // Every row carries the resulting balance. Stock edits also record the new
          // total, previous total and expected last sequence for this product.
          let total=INITIAL[o.sku],qty,version=epoch;
          for(let i=rows.length-1;i>=0;i--){
            const r=rows[i];
            if(r[1]!==o.sku)continue;
            if(i>=epoch && qty===undefined){qty=r[6];version=i+1;}
            if(!edit&&!o.ref&&qty!==undefined)break;
            if(kind_(r)==='stock'){total=r[7];break;}
          }
          if(qty===undefined)qty=total;
          const sold=total-qty;
          if(edit){
            if(o.version!==version)reason='stale';
            else if(correction && value>total)reason='above';
            else if(!correction && value<sold)reason='below';
            else if(value===(correction?sold:total))reason='same';
            ok=!reason;
          }else if(o.ref) {
            const orig=rows.find((r,i)=>i>=epoch&&r[0]===o.ref);
            ok=!!orig && orig.length===7 && orig[1]===o.sku && orig[5]===null && (orig[4]===b.device||a.role==='admin') &&
                qty<total && reconciled_(rows).byId.get(o.ref).units===1;
          }else ok=qty>0;
          if(ok) {
            const block=Math.floor(rows.length/SIZE);
            const balance=correction?total-value:edit?value-sold:qty+(o.ref?1:-1);
            const row=[o.id,o.sku,Date.now(),o.station,b.device,o.ref,balance];
            if(edit)row.push(value,correction?sold:total,version);
            if(correction)row.push('sold');
            rows.push(row);
            p.setProperty(prefix+block,JSON.stringify(rows.slice(block*SIZE)));
          }
        }
        c.put(prefix,String(rows.length),8);
      }
    } finally {if(lock)lock.releaseLock();}
    const updates=rows.slice(since);
    const removals=updates.some(r=>kind_(r)==='sold' && r[7]<r[8])?reconciled_(rows).removed:null;
    // Carry forward only changed stock totals. Never copy an old remaining balance.
    const totals={};
    if(updates.some(r=>kind_(r)==='reset')){
      for(let i=0;i<since;i++)if(kind_(rows[i])==='stock')totals[rows[i][1]]=rows[i][7];
    }
    const out=updates.map((r,i)=>{
      const mine=r[4]===b.device,full=mine||a.role==='admin',seq=since+i+1;
      const kind=kind_(r);
      const event={seq:seq,id:full?r[0]:'change-'+seq,sku:r[1],kind:kind,at:full?r[2]:0,
        station:full?r[3]:'',mine:mine,ref:r[5],remaining:r[6]};
      if(kind==='reset'){event.totals=Object.assign({},totals);event.at=r[2];}
      if(kind==='stock'){totals[r[1]]=r[7];event.total=r[7];event.previous=r[8];}
      if(kind==='sold'){
        event.sold=r[7];event.beforeSold=r[8];
        if(removals)event.removed=removals.get(seq);
      }
      return event;
    });
    return json_(Object.assign({ok:ok,events:out,reason:reason},b.action==='login'?a:{}));
  }catch(err){return json_({error:'unavailable'});}
}
