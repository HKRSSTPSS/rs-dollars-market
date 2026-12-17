import {useState} from 'react';
import {LockKeyhole,Search,X,PackageOpen} from 'lucide-react';
import items from './products.json';
export function Browse({close}:{close:()=>void}){
 const [category,select]=useState('');
 const [query,search]=useState('');
 const filtered=items.filter(p=>p.code.startsWith(category)&&[p.id,p.name,p.alias,p.category].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
 return <div className="catalogueView">
  <header className="mainHeader"><div className="headInner">
    <img className="brand" src="./brand.webp" alt="卍能鈔市集"/>
    <strong>商品價目表</strong>
    <button className="primary" onClick={close}><LockKeyhole size={17}/>收銀登入</button>
  </div></header>
  <main>
   <div className="toolbar">
     <div className="categories">{['全部','文具','桌遊','舒壓玩具'].map((name,i)=>{
       const key=['','A','B','C'][i];
       return <button key={name} aria-pressed={key===category} onClick={()=>{select(key);search('');window.scrollTo(0,0)}}>{name}</button>
     })}</div>
     <div className="tools"><div className="finder"><Search size={19}/><input type="search" aria-label="搜尋商品" placeholder="搜尋編號或名稱" value={query} onChange={e=>{search(e.target.value);window.scrollTo(0,0)}}/>{query&&<button onClick={()=>search('')} aria-label="清除搜尋"><X size={18}/></button>}</div></div>
   </div>
   <p className="browseHint">只供查看價錢。即時庫存及售貨功能需由當值老師登入。</p>
   <div className="grid">{filtered.map(p=><article className="product" key={p.id}>
     <div className="photo"><img src={p.image} alt="" loading="lazy" className="contain"/><span className="code">{p.code}</span></div>
     <div className="meta"><strong className="productName">{p.name}</strong><div className="price">{p.price} <small>卍 / {p.unit}</small></div></div>
   </article>)}</div>
   {!filtered.length&&<div className="empty"><PackageOpen size={35}/>沒有符合條件的商品</div>}
  </main>
 </div>
}
