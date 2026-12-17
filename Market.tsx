"use client";
import {createContext,useContext,useState,useEffect,useRef,type ReactNode} from 'react';
import {ChartColumn, Store,PackageOpen, LayoutGrid,PencilRuler,Dices,Gamepad2,ChevronDown, ChevronUp, SlidersHorizontal, Search, X, WifiOff, Undo2, CircleCheck, History, Tablet, LockKeyhole, KeyRound, LoaderCircle, CircleAlert, ReceiptText, ShoppingBag, FlaskConical, Package, Check, Banknote, Eye, EyeOff} from 'lucide-react';
import {products,byID,hkClock,type MarketEvent,type Mode,type Order,installCatalogue} from './model';
import {useMarket} from './useMarket';
import {health} from './api';
import {Browse} from './Browse';
import catalog from './products.json';
import Reports from './Reports';

type StoreState=ReturnType<typeof useMarket>;
const cats=[{id:'',title:'全部',icon:LayoutGrid},{id:'A',title:'文具',icon:PencilRuler},{id:'B',title:'桌遊',icon:Dices},{id:'C',title:'舒壓玩具',icon:Gamepad2}];
const filters=['全部庫存','有貨','存量低（≤ 5）','已售罄'];
const GuideMode=createContext(false);
function Modal({title,close,children}:{title:string;close:()=>void;children:ReactNode}){
  const el=useRef<HTMLDialogElement>(null);
  const example=useContext(GuideMode);
  useEffect(()=>{
    if(example)return;
    const dialog=el.current!;
    dialog.showModal();
    const scroll=document.body.style.overflow;
    document.body.style.overflow='hidden';
    return ()=>{dialog.close();document.body.style.overflow=scroll};
  },[]);
  if(example)return <div className="demoShade"><div className="dialog"><div className="diaInner"><div className="dialogTitle"><h2>{title}</h2><button className="square" aria-label="關閉"><X size={22}/></button></div>{children}</div></div></div>;
  return <dialog className="dialog" ref={el} onCancel={close} onClick={e=>{if(e.target===el.current)close()}}>
    <div className="diaInner"><div className="dialogTitle"><h2>{title}</h2><button className="square" aria-label="關閉" onClick={close}><X size={22}/></button></div>{children}</div>
  </dialog>
}
function Switcher({mode,setMode,disabled}:{mode:Mode;setMode:(m:Mode)=>void;disabled?:boolean}){
 return <div className="switcher">{(['live','practice'] as const).map(m=><button type="button" key={m} disabled={disabled} aria-pressed={m===mode} onClick={()=>setMode(m)}>{m==='live'?<Store size={18}/>:<FlaskConical size={18}/>}{m==='live'?'正式收銀':'試用模式'}</button>)}</div>
}
function Brand(){return <img className="brand" src="./brand.webp" alt="卍能鈔市集 RS Dollars Market"/>}
function Enter({s}:{s:StoreState}){
  const [pin,code]=useState(''),[show,toggle]=useState(false),[station,name]=useState(s.station),[mode,choose]=useState<Mode>(s.mode);
  const [bad,setBad]=useState(false);
  const [browse,setBrowse]=useState(false);
  const [probe,setProbe]=useState('正在連接庫存');
  function check(){
    setProbe('正在連接庫存');
    health().then(ok=>setProbe(ok?'庫存服務已連線':'按此重試連線')).catch(e=>setProbe(e.message==='pending'?'庫存待啟用 · 重試':'按此重試連線'));
  }
  useEffect(()=>{check()},[]);
  if(browse)return <Browse close={()=>{setBrowse(false);window.scrollTo(0,0);check()}}/>;
  return <main className="landing">
    <div className="loginShell">
      <div className="cover">
       <picture><source media="(max-width:780px)" srcSet="./banner.webp"/><img src="./keyvisual.webp" alt="卍能鈔市集 · Every Effort Counts."/></picture>
       <div className="eventLabel">2026–27 學年 · 第一次市集</div>
       <div className="where">12 月 18 日（五）<i/> 雨天操場 <i/> 小息、午息</div>
       <div className="posters" aria-hidden="true">{[['A01','文具'],['B02','桌遊'],['C07','舒壓玩具']].map(([id,label])=><div key={id}><img alt="" src={'./'+id+'.webp'}/><b>{label}</b></div>)}</div>
      </div>
      <form className="loginForm" onSubmit={e=>{e.preventDefault();if(!s.rename(station)){setBad(true);return}void s.login(pin,mode)}}>
        <div className="titleHelp"><h1>收銀台登入</h1><a href="?guide=1">操作示範</a></div><p>當值老師請輸入 8 位收銀碼，毋須登入 Google。</p>
        <Switcher mode={mode} setMode={choose} disabled={!!s.pending}/>
        <label htmlFor="station">收銀台名稱</label><div className="field"><Tablet size={20}/><input id="station" autoComplete="off" value={station} onFocus={e=>e.target.select()} onChange={e=>{name(e.target.value);setBad(false)}} maxLength={18} required/></div>
        <label htmlFor="pin">登入密碼</label><div className="field"><KeyRound size={20}/><input id="pin" type={show?'text':'password'} placeholder="輸入收銀碼或管理碼" inputMode="numeric" autoComplete="off" value={pin} onChange={e=>code(e.target.value.replace(/\D/g,'').slice(0,12))} required/><button aria-label={show?'隱藏密碼':'顯示密碼'} className="square" type="button" onClick={()=>toggle(!show)}>{show?<EyeOff size={19}/>:<Eye size={19}/>}</button></div>
        {(bad||s.error)&&<p role="alert" className="warn">{bad?'名稱請用中英文、數字、空格或連字號。':s.error}</p>}
        {mode==='practice'&&<p className="trialText">試用紀錄獨立儲存，不會扣減正式庫存。</p>}
        <button className="primary wide" disabled={s.working||probe.includes('待啟用')}>{s.working?<LoaderCircle className="spin"/>:mode==='live'?'進入收銀台':'進入試用模式'}</button>
        <div className="loginFoot"><button type="button" className="openPrice" onClick={()=>{setBrowse(true);window.scrollTo(0,0)}}><ReceiptText size={17}/>查看價目表</button>
        <button type="button" className={'probe '+(probe==='庫存服務已連線'?'ok':'')} onClick={check} disabled={probe==='正在連接庫存'}><i/>{probe}</button></div>
      </form>
    </div>
  </main>
}
function ChangeSettings({s,close,lock}:{s:StoreState;close:()=>void;lock:()=>void}){
 const [station,set]=useState(s.station),[mode,choose]=useState<Mode>(useContext(GuideMode)?'live':s.mode);
 const [err,setErr]=useState(false);
 return <Modal title="收銀台設定" close={close}>
  <form className="prefs" onSubmit={e=>{e.preventDefault();if(!s.rename(station)){setErr(true);return}if(mode!==s.mode)void s.login('',mode);close()}}>
   <label htmlFor="stand">收銀台名稱</label><div className="field"><Tablet size={20}/><input id="stand" required maxLength={18} value={station} onChange={e=>{set(e.target.value);setErr(false)}}/></div>
   {err&&<p className="warn">名稱請用中英文、數字、空格或連字號。</p>}
   <label>操作模式</label><Switcher mode={mode} setMode={choose} disabled={!!s.pending}/>
   <p>每部 iPad 請用不同名稱。試用模式會同步至其他試用中的收銀台，與正式庫存分開。</p>
   <button className="primary wide" disabled={!!s.pending||s.working}>儲存設定</button>
   <button className="textBtn wide" disabled={!!s.pending} type="button" onClick={lock}><LockKeyhole size={17}/>鎖定及切換帳戶</button>
  </form>
 </Modal>
}
// Only confirmed rows go to reports and history. The current receipt also shows outstanding taps.
function provisional(orders:Order[]):MarketEvent[]{
  return orders.filter(o=>o.kind==='sale').map(o=>({id:o.id,seq:-1,sku:o.sku,kind:'sale' as const,station:o.station,at:0,mine:true,remaining:0,ref:null})).reverse();
}
function Receipt({s,mine,undoed,undo,close,openHistory}:{s:StoreState;mine:MarketEvent[];undoed:Set<string|null>;undo:(e:MarketEvent)=>void;close:()=>void;openHistory:()=>void}){
 const current=[...provisional(s.orders),...mine.filter(e=>e.seq>s.cut&&!undoed.has(e.id))];
 const amount=current.reduce((acc,e)=>acc+byID[e.sku].price,0);
 const today=mine.filter(e=>!undoed.has(e.id));
 return <>
   <div className="sum">
     <div className="sumHead"><span><ReceiptText size={20}/>{s.pending?'暫計金額':'本次小計'}</span><small>{current.length} 件</small><button className="mobileClose" aria-label="收起小計" onClick={close}><ChevronDown/></button></div>
     <div className="sumNum">{amount.toLocaleString('en')}<span>卍能鈔</span></div>
     <div className="ticket-art" aria-hidden="true"><div><Banknote/></div><div><Banknote/></div><i>✦</i><i>✦</i></div>
   </div>
   <div className="bill">
    {current.length===0?<div className="noItems"><div className="emptyBag"><ShoppingBag size={36} strokeWidth={1.55}/><i>✦</i></div><strong>暫未有商品</strong><span>輕觸商品圖，即售出一件</span></div>:
    <div className="billList">{current.map(e=><Line e={e} key={e.id} undo={undo} disabled={!s.online||!!s.pending||!!s.issue}/>)}</div>}
    <div className="end"><button className="primary wide" disabled={!current.length||!!s.pending||!!s.issue||!s.online||s.working} onClick={()=>{s.next();close()}}>{s.pending?<><LoaderCircle size={18} className="spin"/>{s.uncertain?'待核對':s.pending.kind==='undo'?'撤銷中':'等待確認 '+s.orders.length+' 件'}</>:<><CircleCheck size={20}/>下一位</>}</button><small>{s.pending?'確認後才收款及交貨':'只清空小計，已售商品不會回庫'}</small></div>
   </div>
   <button className="historyBtn" onClick={openHistory}><span><History size={19}/>本機銷售紀錄</span><b>{today.length} 件</b></button>
 </>
}
function Line({e,revoked,undo,disabled}:{e:MarketEvent;revoked?:boolean;undo:(e:MarketEvent)=>void;disabled:boolean}){
 const p=byID[e.sku];
 return <div className={'line'+(revoked?' revoked':'')}>
  <img src={p.image} alt=""/><div><b>{p.name}</b><small className={e.seq<0?'amberText':''}>{p.code} · {e.seq<0?'待確認':hkClock(e.at)}</small></div>
  {revoked?<small>已撤銷</small>:<><strong>{p.price} 卍</strong>{e.seq<0?<span className="lineWait"><LoaderCircle className="spin" size={18}/></span>:<button title="撤銷" aria-label={'撤銷 '+p.name} disabled={disabled} onClick={()=>undo(e)}><Undo2 size={19}/></button>}</>}
 </div>
}
export default function Market(){
 const s=useMarket();
 return <Dashboard s={s}/>;
}
function Dashboard({s,step=0}:{s:StoreState;step?:number}){
 const [tab,setTab]=useState<'store'|'reports'>('store');
 const [category,select]=useState(''),[query,search]=useState(''),[stock,filter]=useState(0);
 const [panel,show]=useState(step===1?'settings':step===5?'history':''),[target,undo]=useState<MarketEvent|null>(step===4?s.events[1]:null);
 const [drawer,expand]=useState(step===3);
 const [flash,highlight]=useState('');
 const newest=s.events.filter(x=>x.mine).at(-1);
 useEffect(()=>{
  if(step||!newest?.sku)return;
  highlight(newest.sku);const timer=setTimeout(()=>highlight(''),700);return ()=>clearTimeout(timer);
 },[newest?.seq]);
 useEffect(()=>{if(!s.role){show('');undo(null);expand(false);setTab('store')}},[s.role]);
 useEffect(()=>{if(drawer){const old=document.body.style.overflow;document.body.style.overflow='hidden';return ()=>{document.body.style.overflow=old}}},[drawer]);
 if(s.boot)return <main className="loading"><Brand/><LoaderCircle className="spin" size={26}/></main>;
 if(!s.role)return <Enter s={s}/>;
 const admin=s.role==='admin',training=s.mode==='practice';
 const quantity:Record<string,number>=Object.create(null);
 for(const e of s.events)quantity[e.sku]=e.remaining;
 const outstanding:Record<string,number>=Object.create(null);
 for(const o of s.orders)if(o.kind==='sale')outstanding[o.sku]=(outstanding[o.sku]||0)+1;
 const left=(id:string)=>Math.max(0,(quantity[id]??byID[id].initial)-(outstanding[id]||0));
 const undoed=new Set(s.events.filter(e=>e.kind==='undo').map(e=>e.ref));
 const mine=s.events.filter(e=>e.kind==='sale'&&e.mine).reverse();
 const current=[...provisional(s.orders),...mine.filter(e=>e.seq>s.cut&&!undoed.has(e.id))];
 const amount=current.reduce((a,c)=>a+byID[c.sku].price,0);
 const q=query.trim().toLowerCase().replace(/\s/g,'');
 const items=products.filter(p=>{
  if(category&&!p.code.startsWith(category))return false;
  if(q&&![p.name,p.alias,p.id,p.category].join('').toLowerCase().replace(/\s/g,'').includes(q))return false;
  const n=left(p.id);return [true,n>0,n>0&&n<=5,n===0][stock]
 });
 const close=()=>show('');
 const blocked=!s.online||!!s.pending||s.working||!!s.issue;
 const pause=!s.online||s.working||s.uncertain||!!s.issue||s.pending?.kind==='undo';
 const count=s.orders.length;
 const change=(t:'store'|'reports')=>{setTab(t);window.scrollTo(0,0);expand(false)};
 function reset(){select('');search('');filter(0);window.scrollTo(0,0)}
 const armed=s.online&&!s.working;
 return <div className={'market'+(training?' trial':'')}>
  <header className="mainHeader">
   <div className="headInner">
    <button className="brandBtn" onClick={()=>{change('store');reset()}}><Brand/></button>
    <nav>
      <button className={tab==='store'?'selected':''} onClick={()=>change('store')}><Store size={20}/>收銀台</button>
      {admin&&<button className={tab==='reports'?'selected':''} onClick={()=>change('reports')}><ChartColumn size={20}/>銷售分析</button>}
    </nav>
    <div className="rightActions">
     <span className={'sync '+(!armed||count?'down':'')} role="status"><i/>{s.working?'連接中':!s.online?'離線':s.uncertain?'待核對':count?count+' 筆待確認':'已同步'}</span>
     <button className="station" disabled={!!s.pending||s.working||!!s.issue} onClick={()=>show('settings')}><Tablet size={18}/><span>{s.station}</span><ChevronDown size={16}/></button>
     <button className="square lock" title="鎖定" aria-label="鎖定" disabled={!!s.pending||s.working||!!s.issue} onClick={()=>s.lock()}><LockKeyhole size={19}/></button>
    </div>
   </div>
   {training&&<div className="practice"><FlaskConical size={17}/> 試用模式 · 不影響正式庫存 <button disabled={!!s.pending||!!s.issue} onClick={()=>show('settings')}>切換模式</button></div>}
   {s.issue&&<div className="lost conflict" role="alert"><CircleAlert size={19}/><span>{s.issue}</span><button onClick={()=>{expand(false);s.dismiss()}}>知道了</button></div>}
   {!armed&&!s.working&&<div className="lost" role="alert"><WifiOff size={18}/> 連線中斷，已暫停收銀。<button onClick={s.resync}>重新連線</button></div>}
   {s.pending&&s.uncertain&&<div role="alert" className="lost">{s.orders.length} 筆等候確認，請勿重按商品。<button disabled={!s.online} onClick={s.retry}>核對及重試</button></div>}
  </header>
  {tab==='reports'&&admin?<Reports events={s.events} onUndo={undo} busy={!!s.pending||!!s.issue} offline={!armed} training={training}/>:<main className="storeBody">
   <section className="shelf">
    <div className="toolbar">
     <div className="categories">{cats.map(({id,title,icon:Icon})=><button key={id} aria-pressed={category===id} onClick={()=>{select(id);search('');window.scrollTo(0,0)}}><Icon size={18}/>{title}</button>)}</div>
     <div className="tools">
       <div className="finder"><Search size={19}/><input type="search" aria-label="搜尋商品" placeholder="搜尋編號或名稱" value={query} onChange={e=>{search(e.target.value);window.scrollTo(0,0)}}/>{query&&<button onClick={()=>search('')} aria-label="清除搜尋"><X size={18}/></button>}</div>
       <button className={'square filter'+(stock?' on':'')} aria-label="篩選庫存" onClick={()=>show('stock')}><SlidersHorizontal size={20}/></button>
     </div>
    </div>
    {stock!==0&&<button className="currentFilter" onClick={()=>filter(0)}>{filters[stock]} · {items.length} 款<X size={16}/></button>}
    {items.length?<div className="grid">{items.map((p,i)=>{
     const n=left(p.id),busy=outstanding[p.id]||0,sold=n===0&&!busy;
     return <button key={p.id} className={'product'+(sold?' sold':'')+(flash===p.id?' blink':'')+(busy?' provisional':'')} aria-label={p.id+' '+p.name+' '+p.price+' 卍，'+(sold?'已售罄':'庫存 '+n)} disabled={n===0||pause} onClick={()=>s.act(p.id)}>
      <div className="photo"><img loading={i<16?'eager':'lazy'} alt="" src={p.image} draggable={false} className={['A04','A05','A10','A15','B06','B07','B08','B09','B14','C07','C10'].includes(p.code)?'contain':''}/>
       <span className="code">{p.code}</span>
       {sold&&<span className="soldLabel">已售罄</span>}
       {busy>0&&<span className="queueQty">待確認 × {busy}</span>}
      </div>
      <div className="meta"><span className="productName">{p.name}</span>
       <div className="values"><span className="price">{p.price} <small>卍</small></span><span className={'qty'+(n<=5?' few':'')}><Package size={15} strokeWidth={2}/> {sold?'售罄':(busy?'暫餘 ':'庫存 ')+n}</span></div>
      </div>
     </button>})}</div>:<div className="empty"><PackageOpen size={42}/><strong>沒有符合條件的商品</strong><button className="textBtn" onClick={reset}>顯示所有商品</button></div>}
   </section>
   {drawer&&<button aria-label="離開小計" className="shade" onClick={()=>expand(false)}/>}
   <aside className={'side'+(drawer?' open':'')}><Receipt s={s} mine={mine} undoed={undoed} undo={undo} close={()=>expand(false)} openHistory={()=>{expand(false);show('history')}}/></aside>
   <button className="bottomBar" onClick={()=>expand(true)}><span><ReceiptText size={21}/>{count?'暫計 · '+count+' 筆待確認':'本次小計 · '+current.length+' 件'}</span><b>{amount} 卍 <ChevronUp size={20}/></b></button>
  </main>}
  {panel==='stock'&&<Modal title="篩選庫存" close={close}><div className="options">{filters.map((f,i)=><button key={f} onClick={()=>{filter(i);close();window.scrollTo(0,0)}} aria-pressed={stock===i}>{f}{stock===i&&<Check size={20}/>}</button>)}</div></Modal>}
  {panel==='settings'&&<ChangeSettings s={s} close={close} lock={()=>s.lock()}/>}
  {panel==='history'&&<Modal title="本機銷售紀錄" close={close}><div className="myLog">{!mine.length?<p>此裝置暫未有銷售紀錄。</p>:mine.map(e=><Line key={e.id} e={e} revoked={undoed.has(e.id)} undo={undo} disabled={blocked}/>)}</div></Modal>}
  {target&&<Modal title="撤銷這筆銷售？" close={()=>undo(null)}>
   <div className="undoReview"><img src={byID[target.sku].image} alt=""/><div><b>{byID[target.sku].name}</b><p>{target.station} · {hkClock(target.at)} · {byID[target.sku].price} 卍</p></div></div>
   <p>確認後會補回 1 件庫存，並扣回相應的卍能鈔。</p>
   <div className="confirm"><button onClick={()=>undo(null)}>取消</button><button className="primary" disabled={blocked||undoed.has(target.id)} onClick={()=>{s.act(target.sku,target.id);undo(null)}}>{undoed.has(target.id)?'已撤銷':'確認撤銷'}</button></div>
  </Modal>}
  {s.note&&!s.issue&&!s.pending&&<div className={'toast'+(s.note.bad?' bad':'')} role="status">{s.note.bad?<CircleAlert size={19}/>:<CircleCheck size={19}/>}{s.note.text}</div>}
 </div>
}

// A self-contained, read-only walkthrough. It never mounts useMarket or accesses the real ledger.
const lessons=[
 ['轉到正式收銀','練習完畢，按「切換模式」，選「正式收銀」再按「儲存設定」。'],
 ['連續揀選商品','按一下 A01，再按 A02。金額即時暫計，橙色「待確認」期間可以繼續選購。'],
 ['核對小計','顯示「已同步」後，收取 7 卍能鈔並交貨，再按「下一位」。'],
 ['撤銷一件','按小計內商品旁的回轉箭嘴，核對商品和時間後按「確認撤銷」。'],
 ['查閱本機紀錄','按過「下一位」仍可從「本機銷售紀錄」撤銷。已劃線的商品已補回庫存。']
];
export function Walkthrough(){
 const [step,pick]=useState(1);
 installCatalogue(catalog);
 const events:MarketEvent[]=[
  {id:'example-a',seq:1,sku:'A01',at:Date.parse('2026-12-18T10:21:03+08:00'),mine:true,station:'文具 1',remaining:25,kind:'sale',ref:null},
  {id:'example-b',seq:2,sku:'A02',at:Date.parse('2026-12-18T10:21:05+08:00'),mine:true,station:'文具 1',remaining:63,kind:'sale',ref:null},
  {id:'example-c',seq:3,sku:'A02',at:Date.parse('2026-12-18T10:21:11+08:00'),mine:true,station:'文具 1',remaining:64,kind:'undo',ref:'example-b'}
 ];
 const orders:Order[]=step===2?[{id:'example-b',device:'example',mode:'live',station:'文具 1',sku:'A02',kind:'sale',ref:null}]:[];
 const noop=()=>{};
 const example:StoreState={role:'staff',mode:step===1?'practice':'live',station:'文具 1',
  events:events.slice(0,[0,0,1,2,2,3][step]),orders,pending:orders[0]||null,working:false,
  online:true,boot:false,error:'',note:null,cut:0,issue:'',uncertain:false,act:noop,rename:()=>false,
  login:async()=>{},lock:noop,next:noop,toast:noop,dismiss:noop,retry:noop,resync:async()=>{}};
 return <div className="demoPage">
  <div className="demoNav">
    <div><b>操作示範　{step} / 5　{lessons[step-1][0]}</b><small>示例畫面，不能交易</small><p>{lessons[step-1][1]}</p></div>
    <nav><button disabled={step===1} onClick={()=>pick(step-1)}>上一步</button>
    {step<5?<button className="demoNext" onClick={()=>pick(step+1)}>下一步</button>:<button onClick={()=>pick(1)}>重看</button>}<a href="./">返回登入</a></nav>
  </div>
  <div className="demoStage" inert><GuideMode.Provider value={true}><Dashboard s={example} step={step} key={step}/></GuideMode.Provider></div>
 </div>
}
