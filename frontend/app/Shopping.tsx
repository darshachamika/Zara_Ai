'use client'
import {useState} from 'react'
import {Heart, Plus, Columns2} from 'lucide-react'
export type Product={id?:string,name:string,price:number,image?:string,url?:string,category?:string,availability?:string,delivery?:string,original?:number}
export const keyOf=(p:Product)=>p.id||p.url||p.name
export const lkr=(n:number)=>'Rs. '+n.toLocaleString('en-LK')
export function trusted(s:unknown){
 try{const u=new URL(String(s));if(u.protocol==='https:'&&/(^|\.)kapruka\.(com|lk)$/.test(u.hostname))return u.href}catch{}
}
export function catalogue(calls:any[]):Product[]{
 const found=new Map<string,Product>()
 function read(x:any,depth=0){
  if(!x||depth>6)return
  if(Array.isArray(x)){x.forEach(y=>read(y,depth+1));return}
  if(typeof x!=='object')return
  const name=x.name??x.product_name??x.title,raw=x.price_lkr??x.price??x.selling_price
  const price=Number(String(raw).replace(/^(?:Rs\.?|LKR)\s*/i,'').replaceAll(',',''))
  if(typeof name==='string'&&name.trim()&&Number.isFinite(price)&&price>0){
   const stock=x.in_stock??x.available,original=Number(x.original_price)
   const p:Product={name,price,id:String(x.product_id??x.id??x.code??''),url:trusted(x.product_url??x.url??x.link),image:trusted(x.image_url??x.image??x.thumbnail??x.images?.[0]),availability:typeof stock==='boolean'?(stock?'In stock':'Out of stock'):typeof x.availability==='string'?x.availability:undefined,delivery:typeof x.delivery==='string'?x.delivery:undefined,original:original>price?original:undefined}
   found.set(keyOf(p),p)
  }else Object.values(x).forEach(v=>read(v,depth+1))
 }
 for(const c of calls)if(['kapruka_search_products','kapruka_get_product'].includes(c.tool)){
  try{read(JSON.parse(c.raw_result))}catch{}
 }
 return [...found.values()].slice(0,20)
}
export function Products({items,wish,compare,add,save,pick}:{items:Product[],wish:Product[],compare:Product[],add:(p:Product)=>void,save:(p:Product)=>void,pick:(p:Product)=>void}){
 const [max,setMax]=useState(''),[sort,order]=useState('')
 const shown=items.filter(x=>!max||x.price<=Number(max)).sort((a,b)=>sort==='up'?a.price-b.price:sort?b.price-a.price:0)
 return <div className="results"><div className="row"><input aria-label="Maximum price in rupees" type="number" min="0" placeholder="Max Rs." value={max} onChange={e=>setMax(e.target.value)}/><select aria-label="Sort products" value={sort} onChange={e=>order(e.target.value)}><option value="">Recommended</option><option value="up">Lowest price</option><option value="down">Highest price</option></select></div>
 <div className="products">{!shown.length&&<p>No matches within this budget.</p>}{shown.map(p=><article key={keyOf(p)}>
 {p.image?<img alt={p.name} loading="lazy" src={p.image}/>:<div className="blank">Kapruka</div>}
 <strong>{p.name}</strong><span>{lkr(p.price)} {p.original&&<del>{lkr(p.original)}</del>}</span><small>{p.availability}</small>
 <details><summary>View details</summary>{p.delivery||'Check delivery for your city.'} {p.url&&<a target="_blank" rel="noreferrer" href={p.url}>Open product ↗</a>}</details>
 <div className="row"><button className="cta" disabled={p.availability==='Out of stock'} onClick={()=>add(p)}><Plus/> Cart</button>
 <button aria-label="Wishlist" aria-pressed={wish.some(x=>keyOf(x)===keyOf(p))} onClick={()=>save(p)}><Heart/></button>
 <button aria-label="Compare" aria-pressed={compare.some(x=>keyOf(x)===keyOf(p))} onClick={()=>pick(p)}><Columns2/></button></div>
 </article>)}</div></div>
}
export function Finder({ask}:{ask:(s:string)=>void}){
 const [step,next]=useState(0),[answers,set]=useState(['Mother','Birthday','2500–5000','',''])
 const labels=['Who is it for?','What’s the occasion?','Budget in LKR','Where and when?']
 const choices=[['Mother','Father','Friend','Partner','Colleague'],['Birthday','Anniversary','Christmas','Graduation','Wedding'],['Under 2500','2500–5000','5000–10000','Above 10000','Custom']]
 const [custom,change]=useState('')
 function update(i:number,v:string){set(answers.map((x,n)=>i===n?v:x))}
 const budget=answers[2]==='Custom'?'under '+custom:answers[2]
 return <form onSubmit={e=>{e.preventDefault();if(step<3)next(step+1);else ask('Find gifts for my '+answers[0]+' for '+answers[1]+', LKR '+budget+', to '+answers[3]+' on '+answers[4]+'. Explain each match and flag any unverified delivery details.')}}>
 <small>STEP {step+1} / 4</small><h3>{labels[step]}</h3>
 {step<3?<div className="row">{choices[step].map(x=><button key={x} type="button" aria-pressed={answers[step]===x} onClick={()=>update(step,x)}>{x}</button>)}</div>:<><label>City<input required pattern=".*\S.*" value={answers[3]} onChange={e=>update(3,e.target.value)}/></label><label>Date<input type="date" required min={new Date().toISOString().slice(0,10)} value={answers[4]} onChange={e=>update(4,e.target.value)}/></label></>}
 {step===2&&answers[2]==='Custom'&&<label>Maximum price<input type="number" required min="1" value={custom} onChange={e=>change(e.target.value)}/></label>}
 <div className="row">{step>0&&<button type="button" onClick={()=>next(step-1)}>Back</button>}<button className="cta">{step===3?'Find gifts':'Continue →'}</button></div></form>
}
