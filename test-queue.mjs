// Deterministic delayed network test of the production state hook and rendered receipt.
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import ts from 'typescript';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
const require=createRequire(import.meta.url);
const products=JSON.parse(readFileSync('products.json','utf8'));
const data=new Map();
const storage={setItem(k,v){data.set(k,v)},getItem(k){return data.get(k)}};
const api={call(input){return new Promise((resolve,reject)=>requests.push({input,resolve,reject}))}};
const source=(file)=>ts.transpileModule(readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
const compiled=new Map();
function load(file,modules,env={}){
  const target={};
  if(!compiled.has(file))compiled.set(file,source(file));
  const fn=Function('exports','require',...Object.keys(env),compiled.get(file));
  fn(target,id=>modules[id]||require(id),...Object.values(env));
  return target;
}
let requests=[];
const model=load('model.ts',{});
const ok=(a,b='')=>assert.ok(a,b);
const after=()=>new Promise(resolve=>setImmediate(resolve));
function start(){
  const slots=[],onMount=[];
  let cursor=0;
  const hooks={
    useState(init){const i=cursor++;if(!(i in slots))slots[i]=init;return [slots[i],v=>{slots[i]=typeof v==='function'?v(slots[i]):v}]},
    useRef(init){const i=cursor++;return slots[i]||(slots[i]={current:init})},
    useEffect(fn){const i=cursor++;if(!slots[i]){slots[i]=true;onMount.push(fn)}}
  };
  const window={addEventListener(){},removeEventListener(){}};
  const document={...window,hidden:false};
  const {useMarket}=load('useMarket.ts',{react:hooks,'./model':model,'./api':api},{
    navigator:{onLine:true},document,window,localStorage:storage,setInterval:()=>1,setTimeout:()=>2,clearTimeout:()=>{}
  });
  return ()=>{cursor=0;const state=useMarket();onMount.splice(0).forEach(fn=>fn());return state};
}
const {default:Market}=load('Market.tsx',{'./model':model,'./useMarket':{useMarket:()=>render()},'./api':api,'./Reports':{},'./Browse':{},'./products.json':products});
const html=()=>renderToStaticMarkup(React.createElement(Market));
const actions=(type)=>requests.filter(t=>t.input.action===type);
const success=(events=[])=>({role:'staff',token:'test-session',items:products,events,ok:true});
const row=(order,seq,remaining)=>({seq,sku:order.sku,id:order.id,station:order.station,mine:true,at:Date.now(),kind:order.kind,ref:order.ref,remaining});
let render=start();
render();const ready=render().login('test-value','practice');
requests[0].resolve(success());await ready;
requests=[];
render().act('A01');render().act('A02');render().act('A03');render().act('A04');
let page=html();
ok(page.includes('暫計金額'));ok(page.includes('17<span>卍能鈔'));ok(page.includes('暫餘 25'));ok(page.includes('4 筆待確認'));
ok(!page.includes('>下一位</button>'));
assert.equal(render().orders.length,4);assert.equal(actions('send').length,3);
render().next();assert.equal(render().cut,0);
const [a,b,c]=actions('send');
const x=row(b.input.order,1,63),y=row(a.input.order,2,25);
a.resolve({ok:true,events:[x,y]});await after();
assert.equal(actions('send').length,4);
assert.equal(render().orders.length,2);
b.resolve({ok:true,events:[x]});await after();
assert.equal(render().events.length,2);
ok(html().includes('17<span>卍能鈔'));
const d=actions('send')[3],z=row(d.input.order,3,65),w=row(c.input.order,4,58);
const syncing=render().resync();
actions('sync').at(-1).resolve({ok:true,events:[z,w]});await syncing;
c.resolve({ok:true,events:[x,y,z,w]});d.reject(new Error('delayed'));await after();
ok(render().online);assert.equal(render().orders.length,0);assert.equal(render().events.length,4);
page=html();ok(page.includes('本次小計'));ok(page.includes('17<span>卍能鈔'));ok(page.includes('>下一位</button>'));
render().next();assert.equal(render().cut,4);ok(html().includes('暫未有商品'));
console.log('PASS Four taps rendered before network replies, limited concurrency, out-of-order replies, polling acknowledgements and post-payment reset.');
requests=[];
const other={...x,sku:'A14-S',seq:5,id:'change-5',mine:false,remaining:1};
const refresh=render().resync();actions('sync')[0].resolve({ok:true,events:[other]});await refresh;
render().act('A14-S');render().act('A14-S');assert.equal(actions('send').length,1);
ok(html().includes('15<span>卍能鈔'));
actions('send')[0].resolve({ok:false,events:[{...other,seq:6,remaining:0,id:'change-6'}]});await after();
ok(render().issue.includes('已售罄'));
ok(html().includes('0<span>卍能鈔'));ok(html().includes('請勿交貨'));
render().dismiss();render().act('A14-S');assert.equal(actions('send').length,1);
console.log('PASS Last-unit rejection removes the provisional price and blocks further sales of an empty item.');
requests=[];
render().act('A05');render().act('A06');
const [p,q]=actions('send'), confirmed=row(p.input.order,7,55);
p.reject(new Error('connection reset'));await after();
ok(render().uncertain);
actions('sync')[0].resolve({ok:true,events:[confirmed]});await after();
assert.equal(render().orders.length,1);ok(render().uncertain);
q.reject(new Error('lost'));await after();
actions('sync')[1].resolve({ok:true,events:[]});await after();
render().retry();
const r=actions('send').at(-1);
assert.equal(q.input.order.id,r.input.order.id);
r.resolve({ok:true,events:[row(q.input.order,8,44)]});await after();
assert.equal(render().events.length,8);
assert.equal(render().orders.length,0);ok(render().online&&!render().uncertain);
console.log('PASS Connection loss. Acknowledged entries leave the queue and retries keep the original ID.');
requests=[];
const before=render().events;
render().act('A07');render().act('A08');
const [k,l]=actions('send');
render=start();render();actions('login').at(-1).resolve(success([...before,row(l.input.order,9,11)]));await after();
assert.equal(render().mode,'practice');assert.equal(render().orders.length,1);ok(render().uncertain);
const n=requests.length;
await render().login('','live');assert.equal(requests.length,n);
render().retry();
assert.equal(actions('send').at(-1).input.order.id,k.input.order.id);
actions('send').at(-1).resolve({ok:true,events:[row(k.input.order,10,126)]});await after();
assert.equal(render().orders.length,0);assert.equal(render().events.length,10);
render().act('A07',k.input.order.id);
const undo=actions('send').at(-1);
render().act('B01');assert.equal(actions('send').at(-1),undo);
undo.resolve({ok:true,events:[row(undo.input.order,11,127)]});await after();
ok(html().includes('庫存 127'));ok(!render().pending);assert.equal(render().events.length,11);
console.log('PASS Reload reconciles accepted rows before replay, prevents switching ledgers, and reverses exactly one unit.');
