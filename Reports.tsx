"use client";

import { useMemo, useState } from "react";
import {
  ArrowDown, ArrowUp, ArrowUpDown, Banknote, ChartNoAxesColumn,
  CircleCheck, Download, Package, Pencil, ReceiptText, Search, ShoppingBag,
  Store as StoreIcon, Timer, Undo2, X,
} from "lucide-react";
import { products, type MarketEvent } from './model';
import "./reports.css";

export type StockSnapshot = {id:string;total:number;sold:number;version:number};
type Props = {
  onEdit: (item: StockSnapshot) => void;
  stockOnly: boolean;
  events: MarketEvent[];
  onUndo: (event: MarketEvent) => void;
  busy: boolean;
  offline: boolean;
  training?: boolean;
};
type Product = (typeof products)[number];
const digits = new Intl.NumberFormat("en-HK");
const qty = (value: number) => digits.format(value);
const productText = (p: Product) => [p.id, p.name, p.category, p.alias].join(" ").toLowerCase();
// The 2026 market always uses HKT, including exports made on devices in other time zones.
const local = (at: number) => new Date(at + 8 * 3600000).toISOString().slice(0, 19).replace("T", " ");
const clock = (at: number) => local(at).slice(11);
const day = (at: number) => local(at).slice(0, 10);
const duration = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return (s >= 3600 ? Math.floor(s / 3600) + " 小時 " : "") +
    (s >= 60 ? Math.floor((s % 3600) / 60) + " 分 " : "") + s % 60 + " 秒";
};

export function summarize(events: MarketEvent[]) {
  const catalog = new Map(products.map(p => [p.id, p]));
  const latest = new Map(events.map(e => [e.sku,e]));
  const totals = new Map(events.filter(e => e.kind === "stock").map(e => [e.sku,e.total]));
  const undone = new Map(events.filter(e => e.kind === "undo").map(e => [e.ref,e.seq]));
  const byId = new Map(events.map(e => [e.id, e.seq]));
  const sales = events.filter(e => e.kind === "sale" && !undone.has(e.id));
  const start = sales[0]?.at;
  const byItem = new Map<string, MarketEvent[]>();
  const periods = new Map<number, { at: number; count: number; amount: number }>();
  const interval = 15 * 60 * 1000;
  for (const sale of sales) {
    if (!byItem.has(sale.sku)) byItem.set(sale.sku, []);
    byItem.get(sale.sku)!.push(sale);
    const at = Math.floor(sale.at / interval) * interval;
    const bucket = periods.get(at) ?? { at, count: 0, amount: 0 };
    bucket.count++;
    bucket.amount += catalog.get(sale.sku)!.price;
    periods.set(at, bucket);
  }
  const rows = products.map(p => {
    const list = byItem.get(p.id) ?? [];
    const sold = list.length;
    const total = totals.get(p.id) ?? p.initial;
    const remaining = total - sold;
    const last = latest.get(p.id);
    const end = remaining === 0 && last?.kind === "sale" ? last : undefined;
    return { p, id: p.id, sold, remaining, rate: total ? sold / total : 0,
      total, version: last?.seq ?? 0, price: p.price, amount: p.price * sold,
      first: list[0]?.at, end, elapsed: end ? Math.max(0, end.at - start) : undefined };
  });
  const inventory = rows.reduce((sum, r) => sum + r.total, 0);
  const depleted = rows.filter(r => r.end).sort((a,b) => a.end!.seq - b.end!.seq);
  const buckets = [...periods.values()].sort((a,b) => a.at - b.at);
  const peak = buckets.reduce((max, p) => p.count > max.count ? p : max, { at: 0, count: 0, amount: 0 });
  const amount = rows.reduce((sum, r) => sum + r.amount, 0);
  const status = (e: MarketEvent) => e.kind === "stock" ? "調整庫存" : e.kind === "undo" ? "撤銷" : undone.has(e.id) ? "已撤銷" : "售出";
  const ledger = [...events].reverse().map(e => ({ e, p: catalog.get(e.sku)!, status: status(e),
    linked: e.ref ? byId.get(e.ref) : undone.get(e.id) }));
  return { inventory, start, count: sales.length, amount, rows, depleted, buckets, peak, ledger };
}

function escapeCsv(value: string | number) {
  if (typeof value === "number") return String(value);
  let clean = value.replace(/[\x00-\x1f]/g, " ");
  if (/^\s*[=+@\-＝＋＠－]/.test(clean)) clean = "'" + clean;
  return '"' + clean.replaceAll('"', '""') + '"';
}
function exportRows(name: string, rows: (number | string)[][]) {
  const csv = rows.map(row => row.map(escapeCsv).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  const el = document.createElement("a");
  el.href = url;
  el.download = "卍能鈔市集_" + name + "_" + local(Date.now()).replace(/[: ]/g, "-") + ".csv";
  document.body.appendChild(el);
  el.click();
  el.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
}

type Sort = "id" | "price" | "total" | "sold" | "remaining" | "rate" | "amount" | "end";
const headers: [Sort, string][] = [
  ["id", "商品"], ["price", "單價"], ["total", "總庫存"], ["sold", "售出"],
  ["remaining", "餘量"], ["rate", "售出率"], ["amount", "回收卍能鈔"], ["end", "售罄時間"]
];

const stockHeaders = headers.filter(([key]) => ["id","total","sold","remaining"].includes(key));

function Item({ p }: { p: Product }) {
  return <div className="rp-item"><img src={p.image} width={40} height={40} alt="" loading="lazy" />
    <div><small>{p.id}</small>{p.name}</div></div>;
}

export default function Reports({ events, onEdit, stockOnly, onUndo, busy, offline, training = false }: Props) {
  const [log, setLog] = useState(false);
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(80);
  const [sort, setSort] = useState<Sort>(stockOnly ? "id" : "sold");
  const [asc, setAsc] = useState(stockOnly);
  const size = products.length;
  const { inventory, start, count, amount, rows, depleted, buckets, peak, ledger } = useMemo(() => summarize(events), [events, size]);
  const query = search.trim().toLowerCase();
  const listed = rows.filter(r => productText(r.p).includes(query)).sort((a,b) => {
    const diff = sort === "end" ? (a.end?.seq ?? 0) - (b.end?.seq ?? 0) :
      sort === "id" ? a.id.localeCompare(b.id) : a[sort] - b[sort];
    if (sort === "end" && !!a.end !== !!b.end) return a.end ? -1 : 1;
    return (asc ? diff : -diff) || a.id.localeCompare(b.id);
  });
  const matches = query ? ledger.filter(({p,e,status,linked}) =>
    [productText(p), e.station, local(e.at), status, "#" + e.seq, linked ? "#" + linked : ""].join(" ").toLowerCase().includes(query)) : ledger;
  const multiDay = count > 0 && day(buckets[0].at) !== day(buckets[buckets.length - 1].at);
  const stamp = (at: number) => multiDay ? local(at).slice(5) : clock(at);
  const tick = (at: number) => clock(at).slice(0,5);
  const metrics = stockOnly ? [
    { title: "總庫存", value: inventory, unit: "件", icon: Package },
    { title: "已售商品", value: count, unit: "件", icon: ShoppingBag },
    { title: "可售餘量", value: inventory - count, unit: "件", icon: StoreIcon },
    { title: "暫無存貨", value: rows.filter(r => !r.remaining).length, unit: "款", icon: CircleCheck },
  ] : [
    { title: "已售商品", value: count, unit: "件", icon: ShoppingBag },
    { title: "回收卍能鈔", value: amount, unit: "卍", icon: Banknote },
    { title: "剩餘庫存", value: inventory - count, unit: "件", icon: Package },
    { title: "已售罄", value: depleted.length, unit: "款", icon: CircleCheck },
  ];
  function download() {
    const name = (training ? "練習_" : "正式_") + (log ? "交易紀錄" : "商品分析");
    const now = local(Date.now());
    const ranking = new Map(depleted.map((r,i) => [r.id,i+1]));
    if (log) {
      exportRows(name, [
        ["序號","交易時間（香港）","收銀台","編號","款式編號","商品","類別","交易類型","狀態","售出變動","單價（卍）","回收變動（卍）","交易後餘量","關聯序號","紀錄 ID","原交易 ID","調整前總庫存","調整後總庫存","匯出時間（香港）"],
        ...ledger.map(({e,p,status,linked}) => [e.seq, local(e.at), e.station, p.code, p.id, p.name, p.category,
          e.kind === "stock" ? "調整庫存" : e.kind === "undo" ? "撤銷" : "售出", status,
          e.kind === "stock" ? 0 : e.kind === "undo" ? -1 : 1, p.price,
          e.kind === "stock" ? 0 : e.kind === "undo" ? -p.price : p.price, e.remaining,
          linked ?? "", e.id, e.ref ?? "", e.previous ?? "", e.total ?? "", now])
      ]);
    } else {
      exportRows(name, [
        ["編號","款式編號","商品","類別","單位","單價（卍）","開市庫存","總庫存","售出","餘量","售出率","回收卍能鈔","全場首宗有效交易（香港）","商品首宗有效交易（香港）","售罄次序","售罄時間（香港）","距全場首宗交易（秒）","匯出時間（香港）"],
        ...rows.map(r => [r.p.code,r.id,r.p.name,r.p.category,r.p.unit,r.price,r.p.initial,r.total,r.sold,r.remaining,
          (r.rate * 100).toFixed(2) + "%", r.amount, count ? local(start) : "",
          r.first != null ? local(r.first) : "", ranking.get(r.id) ?? "",
          r.end ? local(r.end.at) : "", r.elapsed != null ? Math.floor(r.elapsed / 1000) : "", now])
      ]);
    }
  }
  return <div className={stockOnly ? "reports rp-stock" : "reports"}>
    <section className="rp-box rp-metrics" aria-label={stockOnly ? "全場庫存概況" : "全場銷售概況"}>
      {metrics.map(({ title, value, unit, icon: Icon }) =>
        <div key={title}><span><Icon size={18} />{title}</span><strong>{qty(value)}</strong><span>{unit}</span></div>)}
    </section>
    {!stockOnly && <div className="rp-insights">
      <section className="rp-box">
        <h2><ChartNoAxesColumn size={20} />分時銷量</h2>
        <p>每 15 分鐘統計售出件數，只列有銷售的時段。</p>
        {count ? <>
          <div className="rp-chart" role="list" aria-label="分時銷量（件）">
            {buckets.map(b => <div role="listitem" key={b.at} className={b.count === peak.count ? "rp-peak" : ""}
              title={local(b.at) + " · " + b.count + " 件 · " + b.amount + " 卍"}>
              <b>{b.count}</b><i style={{ height: Math.max(3, 93 * b.count / peak.count) }} />
              {multiDay && <small>{local(b.at).slice(5,10)}</small>}<small>{tick(b.at)}</small>
            </div>)}
          </div>
          <div className="rp-foot">最高銷量 <b>{multiDay && local(peak.at).slice(5,10) + " "}{tick(peak.at)}–{tick(peak.at + 900000)}</b> · {peak.count} 件 · {qty(peak.amount)} 卍</div>
        </> : <div className="rp-empty"><ChartNoAxesColumn size={32} />首宗交易後會顯示銷量走勢</div>}
      </section>
      <section className="rp-box">
        <h2><Timer size={20} />售罄次序</h2>
        <p>{count ? "由全場首宗有效交易 " + stamp(start) + " 起計，包含休市時間。" : "由全場首宗有效交易起計，包含休市時間。"}</p>
        {depleted.length ? <ol className="rp-rank">
          {depleted.map((r,i) => <li key={r.id}><span>{i + 1}</span><Item p={r.p} />
            <div>{stamp(r.end!.at)}<small>用時 {duration(r.elapsed!)}</small></div>
          </li>)}
        </ol> : <div className="rp-empty"><Timer size={32} />尚未有商品售罄</div>}
      </section>
    </div>}
    <section className="rp-box rp-table">
      <div className="rp-controls">
        {stockOnly ? <h2><Package size={21}/>庫存管理</h2> : <div className="rp-tabs" role="group" aria-label="報表種類">
          {["商品分析", "交易紀錄"].map((label, i) => <button key={label} aria-pressed={log === !!i}
            onClick={() => {setLog(!!i); setSearch(""); setLimit(80);}}>{i ? <ReceiptText size={17} /> : <Package size={17} />}{label}</button>)}
        </div>}
        <label className="rp-search"><Search size={18}/><input value={search} onChange={e => {setSearch(e.target.value);setLimit(80);}}
          placeholder={log ? "搜尋商品、收銀台或時間" : "搜尋編號、商品或類別"} aria-label={log ? "搜尋交易" : "搜尋商品"} />
          {search && <button onClick={() => setSearch("")} aria-label="清除搜尋"><X size={18} /></button>}</label>
        <button className="rp-export" onClick={download} disabled={offline || (log && !ledger.length)}><Download size={17}/>匯出全部 CSV</button>
      </div>
      <div className="rp-caption">
        {stockOnly ? qty(listed.length) + " 款商品 · 按總庫存數字修改。總庫存包括已售件數，餘量會自動更新。" :
          log ? qty(matches.length) + " 筆紀錄，包含撤銷及庫存調整 · 香港時間" : qty(listed.length) + " 款商品，銷量已扣除撤銷交易 · 香港時間"}
      </div>
      <div className="rp-scroll">
        {log ? <table aria-label="交易紀錄">
          <thead><tr>{["時間", "商品", "收銀台", "狀態", "回收變動", "交易後餘量", "操作"].map((h,i) =>
            <th key={h} className={i < 4 ? "rp-left" : ""}>{h}</th>)}</tr></thead>
          <tbody>{matches.slice(0,limit).map(({e,p,status,linked}) =>
            <tr key={e.id}><td className="rp-left">{clock(e.at)}<small>{day(e.at)} · #{e.seq}</small></td>
              <td className="rp-left"><Item p={p} /></td><td className="rp-left">{e.station}</td>
              <td className={status === "售出" ? "rp-left rp-green" : "rp-left rp-muted"}>{status}{e.kind === "stock" && <small>總庫存 {e.previous} → {e.total}</small>}{linked != null && <small>{e.ref ? "原交易" : "撤銷紀錄"} #{linked}</small>}</td>
              <td>{e.kind === "stock" ? "0" : (e.kind === "undo" ? "−" : "+") + p.price} 卍</td><td>{e.remaining}</td>
              <td>{status === "售出" && <button className="rp-undo" disabled={busy || offline}
                aria-label={"撤銷 " + p.id + " 第 " + e.seq + " 筆交易"} onClick={() => onUndo(e)}><Undo2 size={15}/>撤銷</button>}</td>
            </tr>)}</tbody>
        </table> : <table aria-label={stockOnly ? "庫存管理" : "商品分析"}>
          <thead><tr>{(stockOnly ? stockHeaders : headers).map(([key, label]) => {
            const Icon = sort !== key ? ArrowUpDown : asc ? ArrowUp : ArrowDown;
            return <th key={key} className={key === "id" ? "rp-left" : ""} aria-sort={sort === key ? (asc ? "ascending" : "descending") : "none"}>
              <button onClick={() => {setAsc(sort === key ? !asc : key === "id" || key === "end" || key === "remaining"); setSort(key);}}>{label}<Icon size={14} /></button>
            </th>;
          })}</tr></thead>
          <tbody>{listed.map(r =>
            <tr key={r.id}><td className="rp-left"><Item p={r.p} /></td>{!stockOnly && <td>{r.price} 卍</td>}
              <td><button className="rp-stockEdit" aria-label={r.id + " 修改總庫存，現有 " + r.total + " 件"}
                disabled={busy || offline} onClick={() => onEdit({id:r.id,total:r.total,sold:r.sold,version:r.version})}>
                {qty(r.total)} <Pencil size={15}/></button></td>
              <td><strong>{r.sold}</strong></td><td>{r.remaining}</td>
              {!stockOnly && <><td><div className="rp-rate"><span><i style={{width:r.rate * 100 + "%"}} /></span>{Number((r.rate * 100).toFixed(1))}%</div></td>
              <td>{qty(r.amount)} 卍</td><td className={r.end ? "rp-green" : "rp-muted"}>{r.end ? stamp(r.end.at) : "—"}</td></>}</tr>)}</tbody>
        </table>}
      </div>
      {!(log ? matches : listed).length && <div className="rp-empty">{query ? "找不到符合的紀錄" : "尚未有交易紀錄"}</div>}
      {log && matches.length > limit && <button className="rp-more" onClick={() => setLimit(limit + 80)}>顯示更多紀錄（餘下 {matches.length - limit} 筆）</button>}
    </section>
  </div>;
}
