"use client";
import {createContext,useContext,useState,useEffect,useRef,type ReactNode} from 'react';
import {QrCode,ChartColumn, Store,PackageOpen, LayoutGrid,PencilRuler,Dices,Gamepad2,ChevronDown, ChevronUp, SlidersHorizontal, Search, X, WifiOff, Undo2, CircleCheck, History, Tablet, LockKeyhole, KeyRound, LoaderCircle, CircleAlert, ReceiptText, ShoppingBag, FlaskConical, Package, Check, Banknote, Eye, EyeOff} from 'lucide-react';
import {currentRound,roundStart,correctedUnits,products,byID,hkClock,type MarketEvent,type Mode,type Order,installCatalogue} from './model';
import {useMarket} from './useMarket';
import {health} from './api';
import {Browse} from './Browse';
import catalog from './products.json';
import Reports, {summarize,type StockSnapshot,type RoundReview} from './Reports';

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
        <div className="titleHelp"><h1>收銀台登入</h1><a href="?guide=1">操作示範</a></div><p>當值老師請輸入 8 位收銀碼。管理員請輸入管理碼，可修改庫存、更正銷量及查看銷售分析。</p>
        <Switcher mode={mode} setMode={choose} disabled={!!s.pending}/>
        <label htmlFor="station">收銀台名稱</label><div className="field"><Tablet size={20}/><input id="station" autoComplete="off" value={station} onFocus={e=>e.target.select()} onChange={e=>{name(e.target.value);setBad(false)}} maxLength={18} required/></div>
        <label htmlFor="pin">登入密碼</label><div className="field"><KeyRound size={20}/><input id="pin" type={show?'text':'password'} placeholder="輸入收銀碼或管理碼" inputMode="numeric" autoComplete="off" value={pin} onChange={e=>code(e.target.value.replace(/\D/g,'').slice(0,12))} required/><button aria-label={show?'隱藏密碼':'顯示密碼'} className="square" type="button" onClick={()=>toggle(!show)}>{show?<EyeOff size={19}/>:<Eye size={19}/>}</button></div>
        {(bad||s.error)&&<p role="alert" className="warn">{bad?'名稱請用中英文、數字、空格或連字號。':s.error}</p>}
        {mode==='practice'&&<p className="trialText">試用紀錄獨立儲存，不會扣減正式庫存。</p>}
        <button className="primary wide" disabled={s.working||probe.includes('待啟用')}>{s.working?<LoaderCircle className="spin"/>:mode==='live'?'進入收銀台':'進入試用模式'}</button>
        <div className="loginFoot"><button type="button" className="openPrice" onClick={()=>{setBrowse(true);window.scrollTo(0,0)}}><ReceiptText size={17}/>查看價目表</button>
        <button type="button" className={'probe '+(probe==='庫存服務已連線'?'ok':'')} onClick={check} disabled={probe==='正在連接庫存'}><i/>{probe}</button></div>
        <details className="marketQR" onToggle={e=>{
          const box=e.currentTarget;
          if(box.open)requestAnimationFrame(()=>box.scrollIntoView({block:'nearest'}));
        }}>
          <summary><QrCode size={21}/>收銀台 QR Code<ChevronDown size={18}/></summary>
          <div><img src="./market-qr.png" alt="卍能鈔市集收銀台登入網址 QR Code" width={246} height={246}/>
          <p>用另一部 iPad 掃描，開啟收銀台登入頁。</p>
          <a href="https://hkrsstpss.github.io/rs-dollars-market/">hkrsstpss.github.io/rs-dollars-market/</a></div>
        </details>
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
    <div className="end"><button className="primary wide" disabled={!current.length||!!s.pending||!!s.issue||!s.online||s.working} onClick={()=>{s.next();close()}}>{s.pending?<><LoaderCircle size={18} className="spin"/>{s.uncertain?'待核對':s.pending.kind==='carry'?'開啟下一輪中':s.pending.kind==='reset'?'重置中':s.pending.kind==='sold'?'更正銷量中':s.pending.kind==='stock'?'儲存庫存中':s.pending.kind==='undo'?'撤銷中':'等待確認 '+s.orders.length+' 件'}</>:<><CircleCheck size={20}/>下一位</>}</button><small>{s.pending?'確認後才收款及交貨':'只清空小計，已售商品不會回庫'}</small></div>
   </div>
   <button className="historyBtn" onClick={openHistory}><span><History size={19}/>本機銷售紀錄</span><b>{today.length} 件</b></button>
 </>
}
function Line({e,revoked,reversing,corrected,undo,disabled}:{e:MarketEvent;revoked?:boolean;reversing?:boolean;corrected?:boolean;undo:(e:MarketEvent)=>void;disabled:boolean}){
 const p=byID[e.sku];
 return <div className={'line'+(revoked?' revoked':'')}>
  <img src={p.image} alt=""/><div><b>{p.name}</b><small className={e.seq<0?'amberText':''}>{p.code} · {e.seq<0?'待確認':hkClock(e.at)}</small></div>
  {revoked?<small>{reversing?'撤銷中':corrected?'已更正':'已撤銷'}</small>:<><strong>{p.price} 卍</strong>{e.seq<0?<span className="lineWait"><LoaderCircle className="spin" size={18}/></span>:<button title="撤銷" aria-label={'撤銷 '+p.name} disabled={disabled} onClick={()=>undo(e)}><Undo2 size={19}/></button>}</>}
 </div>
}
export function StockEditor({s,item,close}:{s:StoreState;item:StockSnapshot;close:()=>void}){
 const {id,total,sold,version}=item;
 const p=byID[id];
 const demo=useContext(GuideMode);
 const [draft,setDraft]=useState(demo?'30':String(total));
 const [failed,setFailed]=useState(false);
 const changed=s.events.some(e=>e.seq>version&&e.sku===id);
 const value=Number(draft);
 const invalid=!/^\d{1,6}$/.test(draft)||value<sold;
 const problem=changed?'此商品的庫存有變。請關閉視窗，核對最新數量後再修改。':
   !s.online?'暫時離線，請重新連線後再試。':
   failed?'未能送出修改。請關閉視窗，核對連線及庫存。':
   invalid?'請輸入 '+sold+' 至 999,999 之間的整數。':'';
 return <Modal title="修改總庫存" close={close}>
   <form className="prefs editStock" onSubmit={e=>{
      e.preventDefault();
      if(problem||value===total||s.working||s.pending||s.issue)return;
      if(s.adjust(id,value,version))close();else setFailed(true);
   }}>
    <div className="undoReview"><img src={p.image} alt=""/><div><b>{p.id}　{p.name}</b><p>{s.mode==='practice'?'試用模式 · 不影響正式庫存':'正式收銀 · 同步至所有收銀台'}</p></div></div>
    <div className="stockNow"><div>現時總庫存<b>{total}</b></div><div>已售<b>{sold}</b></div><div>現時餘量<b>{total-sold}</b></div></div>
    <label htmlFor="totalStock">新總庫存（包括已售件數）</label>
    <div className="field"><Package size={20}/><input id="totalStock" type="text" inputMode="numeric" autoComplete="off" aria-describedby="afterStock" aria-invalid={invalid} value={draft} onFocus={e=>e.target.select()} onChange={e=>setDraft(e.target.value.trim())}/>件</div>
    <div id="afterStock" aria-live="polite">{problem?<p className="warn">{problem}</p>:<p>儲存後餘量 <strong>{value-sold} 件</strong>{value===sold?'，將暫停此商品銷售。':'，已售件數不變。'}</p>}</div>
    <div className="confirm"><button type="button" onClick={close}>取消</button><button type="submit" className="primary" disabled={!!problem||total===value||s.working||!!s.pending||!!s.issue}>儲存總庫存</button></div>
   </form>
 </Modal>
}
export function SalesEditor({s,item,close}:{s:StoreState;item:StockSnapshot;close:()=>void}){
 const {id,total,sold,version}=item,p=byID[id];
 const demo=useContext(GuideMode);
 const [draft,setDraft]=useState(demo?'6':String(sold));
 const [failed,setFailed]=useState(false);
 const changed=s.events.some(e=>e.seq>version&&e.sku===id);
 const value=Number(draft),diff=value-sold;
 const invalid=!/^\d{1,6}$/.test(draft)||value>total;
 const problem=changed?'此商品的數量有變。請關閉視窗，核對最新數量後再修改。':
   !s.online?'暫時離線，請重新連線後再試。':
   failed?'未能送出更正。請關閉視窗，核對連線及紀錄。':
   invalid?'請輸入 0 至 '+total+' 之間的整數。':'';
 const disabled=!!problem||!diff||s.working||!!s.pending||!!s.issue;
 return <Modal title="更正銷量" close={close}>
   <form className="prefs editStock editSales" onSubmit={e=>{
      e.preventDefault();
      if(disabled)return;
      if(s.adjust(id,value,version,'sold'))close();else setFailed(true);
   }}>
    <div className="undoReview"><img src={p.image} alt=""/><div><b>{id}　{p.name} · {p.price} 卍</b>
      <p>{s.mode==='practice'?'試用模式 · 不影響正式數據':'正式收銀 · 同步至所有收銀台'}</p></div></div>
    <div className="stockNow"><div>總庫存<b>{total}</b></div><div>已售<b>{sold}</b></div><div>現時餘量<b>{total-sold}</b></div></div>
    <label htmlFor="soldCount">正確的累計售出件數</label>
    <div className="field"><ShoppingBag size={20}/><input id="soldCount" inputMode="numeric" autoComplete="off" aria-describedby="afterSales" aria-invalid={invalid} value={draft}
      onFocus={e=>e.target.select()} onChange={e=>setDraft(e.target.value.trim())}/>件</div>
    <div id="afterSales" aria-live="polite">{problem?<p className="warn">{problem}</p>:<>
      <div className="salesPreview"><div>更正後餘量<strong>{total-value} 件</strong></div>
      <div>此商品回收卍能鈔<strong>{sold*p.price} → {value*p.price} 卍</strong></div></div>
      <p>{diff<0?'將由最近一筆起扣回 '+(-diff)+' 件。要撤銷指定交易，請前往「交易紀錄」。':
          diff>0?'將補錄 '+diff+' 件。補錄會計入銷量及金額，因未有原售出時間，不計入分時銷量或售罄排名。':
          '請輸入全場累計數量。更正前後的數字均會保留在交易紀錄。'}</p>
    </>}</div>
    <div className="confirm"><button type="button" onClick={close}>取消</button><button type="submit" className="primary" disabled={disabled}>儲存銷量</button></div>
   </form>
 </Modal>
}
function RoundDialog({s,review,close}:{s:StoreState;review:RoundReview;close:()=>void}){
 const [failed,setFailed]=useState(false);
 const stale=review.version!==(s.events.at(-1)?.seq??0);
 const mode=s.mode==='practice'?'試用':'正式';
 const carry=review.kind==='carry';
 const remaining=review.inventory-review.count;
 return <Modal title={carry?'開啟下一輪'+mode+'銷售？':'重置'+mode+'銷售分析？'} close={close}>
   {carry?<p>每款商品的現有餘量會成為下一輪的開市庫存。售罄商品維持 0 件。所有{mode}收銀台的銷量、金額及小計會由零開始。</p>:
     <p>所有{mode}收銀台的本輪銷售及小計將歸零。每款商品的餘量會回復至目前設定的總庫存。</p>}
   <div className="salesPreview">
     <div>累計售出<strong>{review.count} → 0 件</strong></div>
     <div>回收卍能鈔<strong>{review.amount} → 0 卍</strong></div>
     <div>{carry?'餘量 → 下輪開市庫存':'可售餘量'}<strong>{remaining} → {carry?remaining:review.inventory} 件</strong></div>
   </div>
   <p className="resetNote">請先確認各收銀台已同步。本輪紀錄會封存，日後可查閱及匯出。{mode==='正式'?'試用':'正式'}模式不受影響。</p>
   {(stale||failed||!s.online)&&<p role="alert" className="warn">{stale?'交易紀錄有變，請關閉後重新核對。':'請關閉視窗，檢查連線後重試。'}</p>}
   <div className="confirm"><button onClick={close}>取消</button>
    <button className={carry?'primary':'primary resetConfirm'} disabled={stale||failed||s.working||!!s.issue||!!s.pending||!s.online}
      onClick={()=>{if(s.changeRound(review.version,review.kind))close();else setFailed(true)}}>{carry?'確認開啟下一輪':'確認重置'+mode+'數據'}</button>
   </div>
 </Modal>
}
export default function Market(){
 const s=useMarket();
 return <Dashboard s={s}/>;
}
function Dashboard({s,step=0}:{s:StoreState;step?:number}){
 const [tab,setTab]=useState<'store'|'reports'|'inventory'>(step>=12?'reports':step>=6?'inventory':'store');
 const [editing,edit]=useState<StockSnapshot|null>(step===7||step===10?{id:'A01',sold:8,total:26,version:8,sales:step===10}:null);
 const [review,setReview]=useState<RoundReview|null>(()=>{
   if(step!==13)return null;
   const {inventory,count,amount}=summarize(s.events);
   return {kind:'carry',version:s.events.at(-1)?.seq??0,inventory,count,amount};
 });
 const opening=roundStart(s.events),epoch=opening?.seq??0;
 useEffect(()=>{if(!step){setReview(null);edit(null)}},[epoch,s.role,s.mode]);
 const [category,select]=useState(''),[query,search]=useState(''),[stock,filter]=useState(0);
 const [panel,show]=useState(step===1?'settings':step===5?'history':'');
 const [drawer,expand]=useState(step===3||step===4);
 const [flash,highlight]=useState('');
 const newest=s.events.filter(x=>x.mine).at(-1);
 useEffect(()=>{
  if(step||!newest?.sku)return;
  highlight(newest.sku);const timer=setTimeout(()=>highlight(''),700);return ()=>clearTimeout(timer);
 },[newest?.seq]);
 useEffect(()=>{if(!s.role){edit(null);show('');expand(false);setTab('store')}},[s.role]);
 useEffect(()=>{if(drawer){const old=document.body.style.overflow;document.body.style.overflow='hidden';return ()=>{document.body.style.overflow=old}}},[drawer]);
 if(s.boot)return <main className="loading"><Brand/><LoaderCircle className="spin" size={26}/></main>;
 if(!s.role)return <Enter s={s}/>;
 const admin=s.role==='admin',training=s.mode==='practice';
 const quantity:Record<string,number>=Object.assign(Object.create(null),opening?.totals);
 for(const e of s.events)if(e.kind!=='reset')quantity[e.sku]=e.remaining;
 const outstanding:Record<string,number>=Object.create(null);
 for(const o of s.orders)if(o.kind==='sale')outstanding[o.sku]=(outstanding[o.sku]||0)+1;
 const undoed=new Set(s.events.filter(e=>e.kind==='undo').map(e=>e.ref));
 const mine=s.events.filter(e=>e.kind==='sale'&&e.mine).reverse();
 const corrected=correctedUnits(s.events);
 for(const e of s.events)if(e.kind==='sale'&&corrected.has(e.seq))undoed.add(e.id);
 const returning=s.pending?.kind==='undo'&&!undoed.has(s.pending.ref)?s.pending:null;
 if(returning)undoed.add(returning.ref);
 const left=(id:string)=>Math.max(0,(quantity[id]??byID[id].initial)-(outstanding[id]||0)+(returning?.sku===id?1:0));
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
 function undo(e:MarketEvent){
  if(blocked||e.kind!=='sale'||undoed.has(e.id)||e.seq<1)return;
  s.act(e.sku,e.id);
 }
 const pause=!s.online||s.working||s.uncertain||!!s.issue||!!s.pending&&s.pending.kind!=='sale';
 const count=s.orders.length;
 const change=(t:typeof tab)=>{setTab(t);window.scrollTo(0,0);expand(false)};
 function reset(){select('');search('');filter(0);window.scrollTo(0,0)}
 const armed=s.online&&!s.working;
 return <div className={'market'+(training?' trial':'')+(admin?' adminMarket':'')}>
  <header className={'mainHeader'+(admin?' isAdmin':'')}>
   <div className="headInner">
    <button className="brandBtn" onClick={()=>{change('store');reset()}}><Brand/></button>
    <nav>
      <button className={tab==='store'?'selected':''} onClick={()=>change('store')}><Store size={20}/>收銀台</button>
      {admin&&<button className={tab==='inventory'?'selected':''} onClick={()=>change('inventory')}><Package size={20}/>庫存管理</button>}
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
   {returning&&!s.uncertain&&<div className="savingStock" role="status"><LoaderCircle size={16} className="spin"/>正在撤銷 {returning.sku} · 補回 1 件 · 扣回 {byID[returning.sku].price} 卍</div>}
   {s.pending?.kind==='carry'&&!s.uncertain&&<div className="savingStock" role="status"><LoaderCircle size={16} className="spin"/>正在封存本輪紀錄，按目前餘量開啟下一輪</div>}
   {s.pending?.kind==='reset'&&!s.uncertain&&<div className="savingStock" role="status"><LoaderCircle size={16} className="spin"/>正在封存本輪紀錄及重置銷售分析</div>}
   {s.pending?.kind==='sold'&&!s.uncertain&&<div className="savingStock" role="status"><LoaderCircle size={16} className="spin"/>正在更正 {s.pending.sku} 累計售出至 {s.pending.sold} 件</div>}
   {s.pending?.kind==='stock'&&!s.uncertain&&<div className="savingStock" role="status"><LoaderCircle size={16} className="spin"/>正在儲存 {s.pending.sku} 總庫存至 {s.pending.total} 件</div>}
   {s.pending&&s.uncertain&&<div role="alert" className="lost">{s.pending.kind==='carry'?'開啟下一輪待核對，請勿重複操作。':s.pending.kind==='reset'?'重置待核對，請勿重複操作。':s.pending.kind==='undo'?'撤銷待核對，請勿重複操作。':s.pending.kind==='sold'?'銷量更正待確認，請勿重複修改。':s.pending.kind==='stock'?'庫存修改待確認，請勿重複修改。':s.orders.length+' 筆等候確認，請勿重按商品。'}<button disabled={!s.online} onClick={s.retry}>核對及重試</button></div>}
  </header>
  {tab!=='store'&&admin?<Reports key={tab+s.mode+epoch} onReview={setReview} stockOnly={tab==='inventory'} undoing={returning?.ref} onEdit={edit} events={s.history} onUndo={undo} busy={!!s.pending||!!s.issue} offline={!armed} training={training}/>:<main className="storeBody">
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
     const n=left(p.id),reversing=returning?.sku===p.id,busy=outstanding[p.id]||(reversing?1:0),sold=n===0&&!busy;
     return <button key={p.id} className={'product'+(sold?' sold':'')+(flash===p.id?' blink':'')+(busy?' provisional':'')} aria-label={p.id+' '+p.name+' '+p.price+' 卍，'+(sold?'已售罄':'庫存 '+n)} disabled={n===0||pause} onClick={()=>s.act(p.id)}>
      <div className="photo"><img loading={i<16?'eager':'lazy'} alt="" src={p.image} draggable={false} className={['A04','A05','A10','A15','B06','B07','B08','B09','B14','C07','C10'].includes(p.code)?'contain':''}/>
       <span className="code">{p.code}</span>
       {sold&&<span className="soldLabel">已售罄</span>}
       {busy>0&&<span className="queueQty">{reversing?'撤銷中':'待確認 × '+busy}</span>}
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
  {review&&admin&&<RoundDialog s={s} review={review} close={()=>setReview(null)}/>}
  {editing&&admin&&(editing.sales?<SalesEditor item={editing} s={s} close={()=>edit(null)}/>:<StockEditor item={editing} s={s} close={()=>edit(null)}/>)}
  {panel==='stock'&&<Modal title="篩選庫存" close={close}><div className="options">{filters.map((f,i)=><button key={f} onClick={()=>{filter(i);close();window.scrollTo(0,0)}} aria-pressed={stock===i}>{f}{stock===i&&<Check size={20}/>}</button>)}</div></Modal>}
  {panel==='settings'&&<ChangeSettings s={s} close={close} lock={()=>s.lock()}/>}
  {panel==='history'&&<Modal title="本機銷售紀錄" close={close}><div className="myLog">{!mine.length?<p>此裝置暫未有銷售紀錄。</p>:mine.map(e=><Line key={e.id} e={e} revoked={undoed.has(e.id)} reversing={returning?.ref===e.id} corrected={corrected.has(e.seq)} undo={undo} disabled={blocked}/>)}</div></Modal>}
  {s.note&&!s.issue&&!s.pending&&<div className={'toast'+(s.note.bad?' bad':'')} role="status">{s.note.bad?<CircleAlert size={19}/>:<CircleCheck size={19}/>}{s.note.text}</div>}
 </div>
}

// A self-contained, read-only walkthrough. It never mounts useMarket or accesses the real ledger.
const lessons=[
 ['轉到正式收銀','練習完畢，按「切換模式」，選「正式收銀」再按「儲存設定」。'],
 ['連續揀選商品','按一下 A01，再按 A02。金額即時暫計，橙色「待確認」期間可以繼續選購。'],
 ['核對小計','顯示「已同步」後，收取 7 卍能鈔並交貨，再按「下一位」。'],
 ['一按撤銷','按商品旁的回轉箭嘴即撤銷，無須再確認。例子中撤銷 A02 會補回 1 件，並從小計扣回 5 卍能鈔。'],
 ['查閱本機紀錄','按過「下一位」仍可從「本機銷售紀錄」撤銷。已劃線的商品已補回庫存。']
];
const stockLessons=[
 ['找到商品','用管理碼登入「正式收銀」，按「庫存管理」，搜尋 A01，再按總庫存一欄的 26。'],
 ['輸入新總庫存','將 26 改為 30。已售 8 件，餘量會由 18 增至 22 件。核對後按「儲存總庫存」。'],
 ['核對同步結果','見到「已同步」後，核對 A01 總庫存 30、已售 8、餘量 22。修改紀錄可在「銷售分析」的「交易紀錄」查看。']
];
const salesLessons=[
 ['找到商品','用管理碼登入，按「庫存管理」，搜尋 A01，再按「售出」一欄的 8。'],
 ['更正銷量','多記了 2 件，將累計售出由 8 改為 6。核對餘量及金額後按「儲存銷量」。'],
 ['核對同步結果','見到「已同步」後，核對 A01 已售 6 件、餘量 20 件。可在「銷售分析」的「交易紀錄」查看更正。']
];
const roundLessons=[
 ['選擇開啟下一輪','用管理碼登入，進入「銷售分析」，按「開啟下一輪」。下方圖表按分鐘顯示有銷售的時段。'],
 ['核對開市庫存','請先確認各收銀台已同步。例子中全場餘下 1,063 件，確認開啟下一輪後仍有 1,063 件。'],
 ['查看本輪及封存紀錄','本輪銷量及金額由零開始。按「本輪銷售」可選擇已封存的上一輪，查閱或匯出紀錄。']
];
export function Walkthrough({stockGuide=false,salesGuide=false,roundGuide=false}:{stockGuide?:boolean;salesGuide?:boolean;roundGuide?:boolean}){
 const [page,pick]=useState(1);
 const pages=roundGuide?roundLessons:salesGuide?salesLessons:stockGuide?stockLessons:lessons;
 const step=roundGuide?page+11:salesGuide?page+8:stockGuide?page+5:page;
 const adminGuide=stockGuide||salesGuide||roundGuide;
 installCatalogue(catalog);
 const events:MarketEvent[]=[
  {id:'example-a',seq:1,sku:'A01',at:Date.parse('2026-12-18T10:21:03+08:00'),mine:true,station:'文具 1',remaining:25,kind:'sale',ref:null},
  {id:'example-b',seq:2,sku:'A02',at:Date.parse('2026-12-18T10:21:05+08:00'),mine:true,station:'文具 1',remaining:63,kind:'sale',ref:null},
  {id:'example-c',seq:3,sku:'A02',at:Date.parse('2026-12-18T10:21:11+08:00'),mine:true,station:'文具 1',remaining:64,kind:'undo',ref:'example-b'}
 ];
 const stockExamples:MarketEvent[]=adminGuide?Array.from({length:8},(_,i)=>({...events[0],id:'sample-'+i,seq:i+1,remaining:25-i,at:events[0].at+(roundGuide?[0,12000,24000,60000,72000,96000,110000,180000][i]:5000*i)})):[];
 if(step===14)stockExamples.push({...events[0],id:'sample-round',seq:9,at:events[0].at+240000,kind:'reset',sku:'*',remaining:0,carry:true,totals:{A01:18}});
 if(step===11)stockExamples.push({...events[0],id:'sample-sold',seq:9,at:events[0].at+60000,kind:'sold',beforeSold:8,sold:6,remaining:20,removed:[[8,1],[7,1]]});
 if(step===8)stockExamples.push({...events[0],id:'sample-edit',seq:9,at:events[0].at+60000,kind:'stock',previous:26,total:30,remaining:22});
 const orders:Order[]=step===2?[{id:'example-b',device:'example',mode:'live',station:'文具 1',sku:'A02',kind:'sale',ref:null}]:[];
 const noop=()=>{};
 const demoEvents=adminGuide?stockExamples:events.slice(0,[0,0,1,2,2,3][step]);
 const example:StoreState={role:adminGuide?'admin':'staff',mode:step===1?'practice':'live',station:'文具 1',
  events:currentRound(demoEvents),history:demoEvents,changeRound:()=>false,orders,pending:orders[0]||null,working:false,
  online:true,boot:false,error:'',note:null,cut:0,issue:'',uncertain:false,act:noop,adjust:()=>false,rename:()=>false,
  login:async()=>{},lock:noop,next:noop,toast:noop,dismiss:noop,retry:noop,resync:async()=>{}};
 return <div className="demoPage">
  <div className="demoNav">
    <div><b>{roundGuide?'開啟下一輪示範':salesGuide?'銷量示範':stockGuide?'庫存示範':'操作示範'}　{page} / {pages.length}　{pages[page-1][0]}</b><small>示例畫面，不能交易</small><p>{pages[page-1][1]}</p></div>
    <nav><button disabled={page===1} onClick={()=>pick(page-1)}>上一步</button>
    {page<pages.length?<button className="demoNext" onClick={()=>pick(page+1)}>下一步</button>:<button onClick={()=>pick(1)}>重看</button>}<a href="./">返回登入</a></nav>
  </div>
  <div className="demoStage" inert><GuideMode.Provider value={true}><Dashboard s={example} step={step} key={step}/></GuideMode.Provider></div>
 </div>
}
