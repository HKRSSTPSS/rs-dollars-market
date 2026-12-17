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
  return json_({service:'rs-market-v2',stockEdit:true,ready:STAFF.length===43 && ADMIN.length===43});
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
      if(lock) {
        const o=b.order;
        if(!o || o.device!==b.device || b.mode!==o.mode || typeof o.sku!=='string' ||
          !Object.prototype.hasOwnProperty.call(INITIAL,o.sku) || typeof o.id!=='string' ||
          !/^[0-9a-f]{32}$/.test(o.id) || typeof o.station!=='string' ||
          !/^[\u3400-\u9fffA-Za-z0-9][\u3400-\u9fffA-Za-z0-9 _-]{0,17}$/.test(o.station) ||
          !(['sale','stock'].includes(o.kind)?o.ref===null:o.kind==='undo'&&typeof o.ref==='string'&&/^[a-f0-9]{32}$/.test(o.ref)))
          return json_({error:'invalid'});
        const edit=o.kind==='stock';
        if(edit && a.role!=='admin')return json_({error:'forbidden'});
        if(edit && (!Number.isSafeInteger(o.total)||o.total<0||o.total>999999||
            !Number.isSafeInteger(o.version)||o.version<0))return json_({error:'invalid'});
        const dup=rows.find(r=>r[0]===o.id);
        if(dup) {
          ok=dup[1]===o.sku && dup[4]===b.device && dup[5]===o.ref && (dup.length>7)===edit &&
             (!edit || (dup[7]===o.total && dup[9]===o.version));
          if(!ok)reason='conflict';
        }
        else {
          // Every row carries the resulting balance. Stock edits also record the new
          // total, previous total and expected last sequence for this product.
          let total=INITIAL[o.sku],qty=total,version=0;
          for(let i=rows.length-1;i>=0;i--){
            const r=rows[i];
            if(r[1]!==o.sku)continue;
            if(!version){qty=r[6];version=i+1;}
            if(!edit&&!o.ref)break;
            if(r.length>7){total=r[7];break;}
          }
          if(edit){
            if(o.version!==version)reason='stale';
            else if(o.total<total-qty)reason='below';
            else if(o.total===total)reason='same';
            ok=!reason;
          }else if(o.ref) {
            const orig=rows.find(r=>r[0]===o.ref);
            ok=!!orig && orig.length===7 && orig[1]===o.sku && orig[5]===null && (orig[4]===b.device||a.role==='admin') &&
                !rows.some(r=>r[5]===o.ref) && qty<total;
          }else ok=qty>0;
          if(ok) {
            const block=Math.floor(rows.length/SIZE);
            const row=[o.id,o.sku,Date.now(),o.station,b.device,o.ref,edit?qty+o.total-total:qty+(o.ref?1:-1)];
            if(edit)row.push(o.total,total,version);
            rows.push(row);
            p.setProperty(prefix+block,JSON.stringify(rows.slice(block*SIZE)));
          }
        }
        c.put(prefix,String(rows.length),8);
      }
    } finally {if(lock)lock.releaseLock();}
    const out=rows.slice(since).map((r,i)=>{
      const mine=r[4]===b.device,full=mine||a.role==='admin',seq=since+i+1;
      return {seq:seq,id:full?r[0]:'change-'+seq,sku:r[1],kind:r.length>7?'stock':r[5]?'undo':'sale',at:full?r[2]:0,
        station:full?r[3]:'',mine:mine,ref:r[5],remaining:r[6],total:r[7],previous:r[8]};
    });
    return json_(Object.assign({ok:ok,events:out,reason:reason},b.action==='login'?a:{}));
  }catch(err){return json_({error:'unavailable'});}
}
