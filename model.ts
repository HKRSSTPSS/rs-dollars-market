export type Product = {id:string;code:string;name:string;alias:string;price:number;unit:string;category:string;image:string;initial:number};
// The public login shell contains no inventory data. Install after staff verification.
export const products: Product[] = [];
export const byID: Record<string,Product> = Object.create(null);
export function installCatalogue(items:Product[]) {
  products.splice(0, products.length, ...items);
  for(const p of items) byID[p.id]=p;
}
export type MarketEvent = {
  seq:number; id:string; sku:string; kind:"sale"|"undo"|"stock"; at:number;
  total?:number; previous?:number;
  station:string; ref:string|null; remaining:number; mine?:boolean;
};
export type Order = {id:string;kind:"sale"|"undo"|"stock";sku:string;station:string;ref:string|null;mode:Mode;device:string;total?:number;version?:number};
export type Mode = "live" | "practice";
export type Role = "staff" | "admin";
export const hkClock=(time:number)=>new Date(time+28800000).toISOString().slice(11,19);
