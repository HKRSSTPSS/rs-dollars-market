export type Product = {id:string;code:string;name:string;alias:string;price:number;unit:string;category:string;image:string;initial:number};
// The public login shell contains no inventory data. Install after staff verification.
export const products: Product[] = [];
export const byID: Record<string,Product> = Object.create(null);
export function installCatalogue(items:Product[]) {
  products.splice(0, products.length, ...items);
  for(const p of items) byID[p.id]=p;
}
export type MarketEvent = {
  seq:number; id:string; sku:string; kind:"sale"|"undo"|"stock"|"sold"|"reset"; at:number;
  total?:number; previous?:number; sold?:number; beforeSold?:number;
  totals?:Record<string,number>;
  carry?:boolean; // Round boundary with each SKU's closing quantity as the next opening.
  removed?:[number,number][]; // [source sequence, number of corrected units]
  station:string; ref:string|null; remaining:number; mine?:boolean;
};
export type RoundAction = "reset"|"carry";
export type Order = {id:string;kind:"sale"|"undo"|"stock"|"sold"|RoundAction;sku:string;station:string;ref:string|null;mode:Mode;device:string;total?:number;sold?:number;version?:number;epoch?:number};
export type Mode = "live" | "practice";
export type Role = "staff" | "admin";
export const hkClock=(time:number)=>new Date(time+28800000).toISOString().slice(11,19);

// The server returns sequence numbers even when another till's IDs are masked.
export function correctedUnits(events:MarketEvent[]){
  const result=new Map<number,{units:number;by:number}>();
  for(const e of events)if(e.kind==='sold'&&e.removed){
    for(const [seq,n] of e.removed)result.set(seq,{units:(result.get(seq)?.units??0)+n,by:e.seq});
  }
  return result;
}
export function salesDelta(e:MarketEvent){
  return e.kind==='sold'?e.sold!-e.beforeSold!:(e.kind==='reset'||e.kind==='stock')?0:e.kind==='undo'?-1:1;
}

export function currentRound(events:MarketEvent[]){
  for(let i=events.length-1;i>=0;i--)if(events[i].kind==='reset')return events.slice(i);
  return events;
}
export function roundStart(events:MarketEvent[]){
  return events[0]?.kind==='reset'?events[0]:undefined;
}
