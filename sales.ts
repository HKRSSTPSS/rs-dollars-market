import type {Order,Role,MarketEvent} from './model';
import inventory from "./products.json";
export const catalogue=inventory;
export const validID=(s:unknown):s is string=> typeof s==="string" && /^[a-f0-9-]{32,40}$/i.test(s);
export const validMode=(s:unknown)=>s==='live'||s==='practice';
const columns="seq,id,sku,kind,at,station,ref,remaining";
// All stock reads for a mutation are inside the same INSERT. There is no
// application-level read/check/write race, even on the last available unit.
export const submitSQL=`
INSERT OR IGNORE INTO activity(id,mode,sku,kind,at,station,device,ref,remaining)
SELECT ?1,?2,?3,?4,CAST((julianday('now') - 2440587.5)*86400000+0.5 AS INTEGER),
       ?5,?6,?7,stock+CASE WHEN ?4='sale' THEN -1 ELSE 1 END
FROM (SELECT COALESCE((SELECT remaining FROM activity WHERE mode=?2 AND sku=?3
        ORDER BY seq DESC LIMIT 1),?8) AS stock)
WHERE (?4='sale' AND stock>0 AND ?7 IS NULL)
   OR (?4='undo' AND stock<?8 AND EXISTS(
        SELECT 1 FROM activity a WHERE a.id=?7 AND a.mode=?2 AND a.sku=?3 AND a.kind='sale'
        AND (?9=1 OR a.device=?6)))`;
export function checkOrder(b:Order) {
  const p=catalogue.find(i=>i.id===b.sku);
  if (!p || !validID(b.id) || !validMode(b.mode) || !validID(b.device) ||
      typeof b.station!=='string' || !/^[\u3400-\u9fffA-Za-z0-9][\u3400-\u9fffA-Za-z0-9 _-]{0,17}$/.test(b.station) ||
      !(b.kind==='sale' ? b.ref===null : b.kind==='undo' && validID(b.ref))) return null;
  return p;
}
export async function feed(db:D1Database, role:Role, device:string, mode:string, since:number, order?:Order){
  // Staff receive their own receipts and anonymous inventory changes. A reversal
  // by an administrator must also invalidate the original cashier's receipt.
  const read=db.prepare(`SELECT ${columns},(device=?1) AS mine FROM activity
    WHERE mode=?2 AND seq>?3 ORDER BY seq`).bind(device,mode,since);
  let events:MarketEvent[], ok=true;
  if(order) {
    const p=checkOrder(order);
    if(!p || device!==order.device || mode!==order.mode) throw Error('invalid');
    const {id,sku,kind,station,ref}=order;
    const put=db.prepare(submitSQL).bind(id,mode,sku,kind,station,device,ref,p.initial,role==='admin'?1:0);
    const ack=db.prepare('SELECT seq FROM activity WHERE id=? AND device=? AND sku=? AND mode=? AND kind=? AND ref IS ?')
      .bind(id,device,sku,mode,kind,ref);
    const results=await db.batch([put,ack,read]);
    ok=results[1].results.length===1;
    events=results[2].results as unknown as MarketEvent[];
  } else events=(await read.all<MarketEvent>()).results;
  const safe=events.map(e=>role==='admin'||e.mine ? {...e,mine:!!e.mine} :
    {seq:e.seq,id:'change-'+e.seq,sku:e.sku,kind:e.kind,at:0,station:'',ref:e.ref,remaining:e.remaining,mine:false});
  return {ok,events:safe};
}
