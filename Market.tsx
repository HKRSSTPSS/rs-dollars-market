"use client";
import {useState,useEffect,useRef,type ReactNode} from 'react';
import {ChartColumn, Store,PackageOpen, LayoutGrid,PencilRuler,Dices,Gamepad2,ChevronDown, ChevronUp, SlidersHorizontal, Search, X, WifiOff, Undo2, CircleCheck, History, Tablet, LockKeyhole, KeyRound, LoaderCircle, CircleAlert, ReceiptText, ShoppingBag, FlaskConical, Package, Check, Banknote, Eye, EyeOff} from 'lucide-react';
import {products,byID,hkClock,type MarketEvent,type Mode} from './model';
import {useMarket} from './useMarket';
import {health} from './api';
import {Browse} from './Browse';
import Reports from './Reports';

type StoreState=ReturnType<typeof useMarket>;
const cats=[{id:'',title:'全部',icon:LayoutGrid},{id:'A',title:'文具',icon:PencilRuler},{id:'B',title:'桌遊',icon:Dices},{id:'C',title:'舒壓玩具',icon:Gamepad2}];
const filters=['全部庫存','有貨','存量低（≤ 5）','已售罄'];
function Modal({title,close,children}:{title:string;close:()=>void;children:ReactNode}){
  const el=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const dialog=el.current!;
    dialog.showModal();
    const scroll=document.body.style.overflow;
    document.body.style.overflow='hidden';
    return ()=>{dialog.close();document.body.style.overflow=scroll};
  },[]);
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
        <h1>收銀台登入</h1><p>輸入收銀碼或管理碼進入市集</p>
        <Switcher mode={mode} setMode={choose} disabled={!!s.pending}/>
        <label htmlFor="station">收銀台名稱</label><div className="field"><Tablet size={20}/><input id="station" autoComplete="off" value={station} onFocus={e=>e.target.select()} onChange={e=>{name(e.target.value);setBad(false)}} maxLength={18} required/></div>
        <label htmlFor="pin">登入密碼</label><div className="field"><KeyRound size={20}/><input id="pin" type={show?'text':'password'} placeholder="輸入密碼" inputMode="numeric" autoComplete="off" value={pin} onChange={e=>code(e.target.value.replace(/\D/g,'').slice(0,12))} required/><button aria-label={show?'隱藏密碼':'顯示密碼'} className="square" type="button" onClick={()=>toggle(!show)}>{show?<EyeOff size={19}/>:<Eye size={19}/>}</button></div>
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
 const [station,set]=useState(s.station),[mode,choose]=useState(s.mode);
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
function Receipt({s,mine,undoed,undo,close,openHistory}:{s:StoreState;mine:MarketEvent[];undoed:Set<string|null>;undo:(e:MarketEvent)=>void;close:()=>void;openHistory:()=>void}){
 const current=mine.filter(e=>e.seq>s.cut&&!undoed.has(e.id));
 const amount=current.reduce((acc,e)=>acc+byID[e.sku].price,0);
 const today=mine.filter(e=>!undoed.has(e.id));
 return <>
   <div className="sum">
     <div className="sumHead"><span><ReceiptText size={20}/>本次小計</span><small>{current.length} 件</small><button className="mobileClose" aria-label="收起小計" onClick={close}><ChevronDown/></button></div>
     <div className="sumNum">{amount.toLocaleString('en')}<span>卍能鈔</span></div>
     <div className="ticket-art" aria-hidden="true"><div><Banknote/></div><div><Banknote/></div><i>✦</i><i>✦</i></div>
   </div>
   <div className="bill">
    {current.length===0?<div className="noItems"><div className="emptyBag"><ShoppingBag size={36} strokeWidth={1.55}/><i>✦</i></div><strong>暫未有商品</strong><span>輕觸商品圖，即售出一件</span></div>:
    <div className="billList">{current.map(e=><Line e={e} key={e.id} undo={undo} disabled={!s.online||!!s.pending}/>)}</div>}
    <div className="end"><button className="primary wide" disabled={!current.length||!!s.pending} onClick={()=>{s.next();close()}}><CircleCheck size={20}/>下一位</button><small>只清空小計，已售商品不會回庫</small></div>
   </div>
   <button className="historyBtn" onClick={openHistory}><span><History size={19}/>本機銷售紀錄</span><b>{today.length} 件</b></button>
 </>
}
function Line({e,revoked,undo,disabled}:{e:MarketEvent;revoked?:boolean;undo:(e:MarketEvent)=>void;disabled:boolean}){
 const p=byID[e.sku];
 return <div className={'line'+(revoked?' revoked':'')}>
  <img src={p.image} alt=""/><div><b>{p.name}</b><small>{p.code} · {hkClock(e.at)}</small></div>
  {revoked?<small>已撤銷</small>:<><strong>{p.price} 卍</strong><button title="撤銷" aria-label={'撤銷 '+p.name} disabled={disabled} onClick={()=>undo(e)}><Undo2 size={19}/></button></>}
 </div>
}
export default function Market(){
 const s=useMarket();
 const [tab,setTab]=useState<'store'|'reports'>('store');
 const [category,select]=useState(''),[query,search]=useState(''),[stock,filter]=useState(0);
 const [panel,show]=useState(''),[target,undo]=useState<MarketEvent|null>(null);
 const [drawer,expand]=useState(false);
 const [flash,highlight]=useState('');
 const newest=s.events.filter(x=>x.mine).at(-1);
 useEffect(()=>{
  if(!newest?.sku)return;
  highlight(newest.sku);const timer=setTimeout(()=>highlight(''),700);return ()=>clearTimeout(timer);
 },[newest?.seq]);
 useEffect(()=>{if(!s.role){show('');undo(null);expand(false);setTab('store')}},[s.role]);
 useEffect(()=>{if(drawer){const old=document.body.style.overflow;document.body.style.overflow='hidden';return ()=>{document.body.style.overflow=old}}},[drawer]);
 if(s.boot)return <main className="loading"><Brand/><LoaderCircle className="spin" size={26}/></main>;
 if(!s.role)return <Enter s={s}/>;
 const admin=s.role==='admin',training=s.mode==='practice';
 const quantity:Record<string,number>=Object.create(null);
 for(const e of s.events)quantity[e.sku]=e.remaining;
 const left=(id:string)=>quantity[id]??byID[id].initial;
 const undoed=new Set(s.events.filter(e=>e.kind==='undo').map(e=>e.ref));
 const mine=s.events.filter(e=>e.kind==='sale'&&e.mine).reverse();
 const current=mine.filter(e=>e.seq>s.cut&&!undoed.has(e.id));
 const amount=current.reduce((a,c)=>a+byID[c.sku].price,0);
 const q=query.trim().toLowerCase().replace(/\s/g,'');
 const items=products.filter(p=>{
  if(category&&!p.code.startsWith(category))return false;
  if(q&&![p.name,p.alias,p.id,p.category].join('').toLowerCase().replace(/\s/g,'').includes(q))return false;
  const n=left(p.id);return [true,n>0,n>0&&n<=5,n===0][stock]
 });
 const close=()=>show('');
 const blocked=!s.online||!!s.pending||s.working;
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
     <span className={'sync '+(!armed?'down':'')} role="status"><i/>{s.working?'連接中':s.online?'已同步':'離線'}</span>
     <button className="station" onClick={()=>show('settings')}><Tablet size={18}/><span>{s.station}</span><ChevronDown size={16}/></button>
     <button className="square lock" title="鎖定" aria-label="鎖定" disabled={!!s.pending} onClick={()=>s.lock()}><LockKeyhole size={19}/></button>
    </div>
   </div>
   {training&&<div className="practice"><FlaskConical size={17}/> 試用模式 · 不影響正式庫存 <button onClick={()=>show('settings')}>切換模式</button></div>}
   {s.pending&&!s.uncertain&&<div className="saving"><LoaderCircle className="spin" size={16}/>正在確認{byID[s.pending.sku]?.name}，請稍候</div>}
   {!armed&&!s.working&&<div className="lost" role="alert"><WifiOff size={18}/> 連線中斷，已暫停收銀。<button onClick={s.resync}>重新連線</button></div>}
   {s.pending&&s.uncertain&&<div role="alert" className="lost">「{byID[s.pending.sku]?.name}」等候確認，請勿重複售貨。<button disabled={!s.online} onClick={s.retry}>核對及重試</button></div>}
  </header>
  {tab==='reports'&&admin?<Reports events={s.events} onUndo={undo} busy={!!s.pending} offline={!armed} training={training}/>:<main className="storeBody">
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
     const n=left(p.id),sold=n===0,busy=s.pending?.sku===p.id;
     return <button key={p.id} className={'product'+(sold?' sold':'')+(flash===p.id?' blink':'')} aria-label={p.id+' '+p.name+' '+p.price+' 卍，'+(sold?'已售罄':'庫存 '+n)} disabled={sold||blocked} onClick={()=>s.act(p.id)}>
      <div className="photo"><img loading={i<16?'eager':'lazy'} alt="" src={p.image} draggable={false} className={['A04','A05','A10','A15','B06','B07','B08','B09','B14','C07','C10'].includes(p.code)?'contain':''}/>
       <span className="code">{p.code}</span>
       {sold&&<span className="soldLabel">已售罄</span>}
       {busy&&<span className="waiting"><LoaderCircle size={30} className="spin"/></span>}
      </div>
      <div className="meta"><span className="productName">{p.name}</span>
       <div className="values"><span className="price">{p.price} <small>卍</small></span><span className={'qty'+(n<=5?' few':'')}><Package size={15} strokeWidth={2}/> {sold?'售罄':'庫存 '+n}</span></div>
      </div>
     </button>})}</div>:<div className="empty"><PackageOpen size={42}/><strong>沒有符合條件的商品</strong><button className="textBtn" onClick={reset}>顯示所有商品</button></div>}
   </section>
   {drawer&&<button aria-label="離開小計" className="shade" onClick={()=>expand(false)}/>}
   <aside className={'side'+(drawer?' open':'')}><Receipt s={s} mine={mine} undoed={undoed} undo={undo} close={()=>expand(false)} openHistory={()=>{expand(false);show('history')}}/></aside>
   <button className="bottomBar" onClick={()=>expand(true)}><span><ReceiptText size={21}/>本次小計 · {current.length} 件</span><b>{amount} 卍 <ChevronUp size={20}/></b></button>
  </main>}
  {panel==='stock'&&<Modal title="篩選庫存" close={close}><div className="options">{filters.map((f,i)=><button key={f} onClick={()=>{filter(i);close();window.scrollTo(0,0)}} aria-pressed={stock===i}>{f}{stock===i&&<Check size={20}/>}</button>)}</div></Modal>}
  {panel==='settings'&&<ChangeSettings s={s} close={close} lock={()=>s.lock()}/>}
  {panel==='history'&&<Modal title="本機銷售紀錄" close={close}><div className="myLog">{!mine.length?<p>此裝置暫未有銷售紀錄。</p>:mine.map(e=><Line key={e.id} e={e} revoked={undoed.has(e.id)} undo={undo} disabled={blocked}/>)}</div></Modal>}
  {target&&<Modal title="撤銷這筆銷售？" close={()=>undo(null)}>
   <div className="undoReview"><img src={byID[target.sku].image} alt=""/><div><b>{byID[target.sku].name}</b><p>{target.station} · {hkClock(target.at)} · {byID[target.sku].price} 卍</p></div></div>
   <p>確認後會補回 1 件庫存，並扣回相應的卍能鈔。</p>
   <div className="confirm"><button onClick={()=>undo(null)}>取消</button><button className="primary" disabled={blocked||undoed.has(target.id)} onClick={()=>{s.act(target.sku,target.id);undo(null)}}>{undoed.has(target.id)?'已撤銷':'確認撤銷'}</button></div>
  </Modal>}
  {s.note&&<div className={'toast'+(s.note.bad?' bad':'')} role="status">{s.note.bad?<CircleAlert size={19}/>:<CircleCheck size={19}/>}{s.note.text}</div>}
 </div>
}
