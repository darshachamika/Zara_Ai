'use client'
import {useState,useEffect,useRef} from 'react'
import {PanelLeft,Search,SquarePen,Gift,Heart,ShoppingBag,Truck,UserRound,Settings,Sun,Moon,Mic,ArrowUp,Square,Copy,RotateCcw,X,Compass,Columns2,History} from 'lucide-react'
import Welcome,{Birth} from './Welcome'
import {Finder,Products,catalogue,keyOf,lkr,trusted,type Product} from './Shopping'
import CheckoutModal,{type DeliveryDetails} from './CheckoutModal'
const api=(process.env.NEXT_PUBLIC_BACKEND_URL||'http://127.0.0.1:5000').replace(/\/$/,'')
type Msg={role:'user'|'assistant',content:string,items?:Product[],tools?:string[]}
type Chat={id:string,messages:Msg[]}
type Profile={name:string,city:string,photo:string,phone:string,email:string,address:string}
const empty:Profile={name:'',city:'',photo:'',phone:'',email:'',address:''}
const menu=[['New conversation',SquarePen],['Search chats',Search],['Discover',Compass],['Gift finder',Gift],['Cart',ShoppingBag],['Wishlist',Heart],['Compare',Columns2],['Order history',History],['Track order',Truck],['Profile',UserRound],['Settings',Settings]] as const
const prompts=[['Birthday cake','Find a birthday cake under Rs. 5,000','1578985545062-69928b1d9587'],['Fresh flowers','Find anniversary roses under Rs. 6,000','1490750967868-88aa4486c946'],['Electronics','Show wireless headphones under Rs. 15,000','1505740420928-5e560c06d30e'],['Gifts for Mum','Find a gift for my mother under Rs. 4,000','1513201099705-a9746e1e201f']]
function read<T,>(k:string,fallback:T):T{try{return JSON.parse(localStorage.getItem('zara_'+k)||'null')??fallback}catch{return fallback}}
function save(k:string,v:unknown){try{localStorage.setItem('zara_'+k,JSON.stringify(v))}catch{}}
const same=(a:Product,b:Product)=>keyOf(a)===keyOf(b)
export default function ChatWindow(){
 const [welcome,show]=useState(true),[light,theme]=useState(false),[status,connect]=useState('Checking'),[side,toggle]=useState(false),[panel,open]=useState(''),[lang,choose]=useState('auto')
 const [history,archive]=useState<Chat[]>([]),[messages,set]=useState<Msg[]>([]),[query,filter]=useState(''),[input,type]=useState(''),[busy,wait]=useState(false),[voice,listen]=useState(false),[notice,say]=useState('')
 const [cart,bag]=useState<Product[]>([]),[wish,like]=useState<Product[]>([]),[compare,select]=useState<Product[]>([]),[profile,user]=useState(empty),[budget,limit]=useState('')
 const [pay,link]=useState<string|null>(null),[order,number]=useState<string|null>(null),[sending,submit]=useState(false)
 const id=useRef(''),ctrl=useRef<AbortController|null>(null),record=useRef<any>(null),end=useRef<HTMLDivElement>(null),field=useRef<HTMLTextAreaElement>(null),dialog=useRef<HTMLDialogElement>(null),orderLock=useRef(false)
 useEffect(()=>{
  id.current=crypto.randomUUID();theme(read('light',false));choose(read('language','auto'));like(read('wish',[]));bag(read('bag',[]));archive(read('chats',[]));user({...empty,...read('profile',empty)})
  const route=()=>{show(location.hash!=='#chat');if(location.hash!=='#chat')open('')};route();window.addEventListener('hashchange',route)
  if('serviceWorker' in navigator)navigator.serviceWorker.register('/zara-worker.js').catch(()=>{})
  return()=>{window.removeEventListener('hashchange',route);record.current?.abort();ctrl.current?.abort()}
 },[])
 useEffect(()=>{if(welcome)return
  let active=true
  async function check(){try{const r=await fetch(api+'/api/health',{signal:AbortSignal.timeout(60000)});if(active)connect(r.ok?'Connected':'Offline')}catch{if(active)connect('Offline')}}
  check();const t=setInterval(check,120000);return()=>{active=false;clearInterval(t)}
 },[welcome])
 useEffect(()=>{if(panel&&panel!=='Checkout')dialog.current?.showModal();else dialog.current?.close()},[panel])
 useEffect(()=>{end.current?.scrollIntoView({block:'end'})},[messages,busy])
 useEffect(()=>{if(!notice)return;const t=setTimeout(()=>say(''),4500);return()=>clearTimeout(t)},[notice])
 function mode(){save('light',!light);theme(!light)}
 function updateCart(a:Product[]){bag(a);save('bag',a)}
 function add(p:Product){updateCart([...cart,p]);say('Added '+p.name+' to cart')}
 function remove(p:Product){const a=cart.slice();a.splice(a.findIndex(x=>same(x,p)),1);updateCart(a)}
 function favorite(p:Product){const a=wish.some(x=>same(x,p))?wish.filter(x=>!same(x,p)):[...wish,p];like(a);save('wish',a)}
 function pick(p:Product){if(compare.some(x=>same(x,p)))select(compare.filter(x=>!same(x,p)));else if(compare.length<3){select([...compare,p]);say('Added to comparison')}else say('Compare up to three products')}
 function remember(a:Msg[]){
  set(a);const chats=[{id:id.current,messages:a.slice(-40)},...history.filter(x=>x.id!==id.current)].slice(0,15);save('chats',chats);archive(chats)
 }
 function switchChat(c?:Chat){ctrl.current?.abort();ctrl.current=null;wait(false);id.current=c?.id||crypto.randomUUID();set(c?.messages||[]);open('');type('');if(innerWidth<850)toggle(false)}
 function go(name:string){if(name==='New conversation')switchChat();else{filter('');open(name);if(innerWidth<850)toggle(false)}}
 function talk(){
  if(voice){record.current?.stop();return}
  const Recognition=(window as any).SpeechRecognition||(window as any).webkitSpeechRecognition
  if(!Recognition){say('Voice input is unavailable in this browser.');return}
  const rec=record.current=new Recognition();rec.lang=lang==='sinhala'?'si-LK':'en-US'
  rec.onresult=(e:any)=>type(e.results[0][0].transcript);rec.onend=()=>listen(false);rec.onerror=()=>say('Check microphone permission and language support.');rec.start();listen(true)
 }
 async function ask(text:string,base=messages){
  if(ctrl.current||!text.trim())return
  const q=text.trim().slice(0,4000),a:Msg[]=[...base,{role:'user',content:q}]
  open('');type('');set(a);wait(true)
  const ac=ctrl.current=new AbortController(),timer=setTimeout(()=>ac.abort(),150000)
  try{
   const r=await fetch(api+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},signal:ac.signal,body:JSON.stringify({messages:a.slice(-20).map(m=>({role:m.role,content:m.content.slice(0,4500)})),language:lang})})
   const data=await r.json()
   if(ctrl.current!==ac)return
   if(!r.ok||data.error||data.had_error||!data.reply)throw Error(data.error||data.reply||'No response. Try again.')
   const calls=data.tool_calls||[],items=catalogue(calls)
   const available=[...items,...base.flatMap(m=>m.items||[])]
   for(const call of calls){
    if(call.tool==='add_to_cart'){
     const matched=available.filter(p=>call.args?.params?.items?.some((x:any)=>x.name===p.name)).filter((p,i,all)=>all.findIndex(x=>same(x,p))===i)
     if(matched.length)updateCart([...cart,...matched]);else say('Choose a returned product to confirm its price.')
    }
    if(call.tool==='show_checkout_button')open('Cart')
   }
   remember([...a,{role:'assistant',content:data.reply.replace(/\x60{3}json[\s\S]*?\x60{3}/g,'').trim()||'Here are the results.',items,tools:calls.map((x:any)=>x.tool.replace('kapruka_','').replaceAll('_',' '))}])
  }catch(e){if(ctrl.current===ac){set(base);type(q);say(ac.signal.aborted?'Stopped. Your message is ready to retry.':e instanceof Error?e.message:'Connection failed')}}
  finally{clearTimeout(timer);if(ctrl.current===ac){wait(false);ctrl.current=null}}
 }
 async function checkout(details:DeliveryDetails){
  if(orderLock.current||!cart.length)return
  orderLock.current=true;submit(true)
  try{
   const payload=JSON.stringify({items:cart.map(({id,name,price})=>({id,name,price})),delivery:details})
   const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(payload))
   const order_key=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')
   const r=await fetch(api+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({checkout:true,order_key,messages:[{role:'user',content:payload}]}),signal:AbortSignal.timeout(150000)})
   const result=await r.json()
   if(!r.ok)throw Error(result.error||'Check your order status.')
   link(trusted(result.payment_url)||null);number(result.order_number||null)
  }catch(e){say(e instanceof Error?e.message:'Check order history before retrying.')}
  finally{submit(false);orderLock.current=false}
 }
 const productProps={wish,compare,add,save:favorite,pick}
 const total=cart.reduce((a,p)=>a+p.price,0)
 const hour=new Date().getHours()
 const cheapest=compare.slice().sort((a,b)=>a.price-b.price)[0]
 const orders=typeof window==='undefined'?[]:read<any[]>('order_history',[])
 const grouped=cart.filter((p,i)=>cart.findIndex(x=>same(x,p))===i)
 function begin(i:number){location.hash='chat';show(false);if(i===1)go('Gift finder');if(i===2)type('Check delivery to ');if(i===3)go('Track order');if(i===4)go('Settings');if(i===5)talk()}
 function promptsView(){return <div className="suggest">{prompts.map(([title,q,img])=><button key={title} disabled={busy} onClick={()=>ask(q)}><img src={'https://images.unsplash.com/photo-'+img+'?w=360&fit=crop&auto=format'} alt=""/><strong>{title}</strong>{q}</button>)}</div>}
 return <div className={'zara '+(light?'day ':'')+(side?'collapsed':'')}><Birth/>
 {welcome?<Welcome start={begin} light={light} toggle={mode}/>:<main className="workspace">
 <aside><a className="logo" href="#"><i className="orb">Z</i>Zara AI</a>{menu.map(([label,Icon])=><button key={label} onClick={()=>go(label)}><Icon/>{label}{label==='Cart'? ' · '+cart.length:label==='Compare'?' · '+compare.length:''}</button>)}
 <small>RECENT CHATS</small>{history.map(c=><button key={c.id} onClick={()=>switchChat(c)}>{c.messages[0]?.content.slice(0,28)}</button>)}</aside>
 <div className="room"><header><button aria-label="Toggle sidebar" onClick={()=>toggle(!side)}><PanelLeft/></button><a href="#" className="logo">Zara AI</a><small className="status">{status==='Checking'?'Connecting…':status}</small>
 <select aria-label="Response language" value={lang} onChange={e=>{choose(e.target.value);save('language',e.target.value)}}><option value="auto">Auto</option><option value="english">English</option><option value="sinhala">සිංහල</option><option value="singlish">Singlish</option></select>
 <button onClick={mode} aria-label="Switch theme">{light?<Moon/>:<Sun/>}</button><button key={cart.length} className="pulse" onClick={()=>go('Cart')}><ShoppingBag/>{cart.length}</button>
 <button aria-label="My profile" onClick={()=>go('Profile')}>{profile.photo?<img className="avatar" src={profile.photo} alt=""/>:<UserRound/>}</button></header>
 <div className="scroll"><div className="conversation">
 {!messages.length&&<section className="greeting"><i className="orb">Z</i><h2>Good {hour<12?'morning':hour<18?'afternoon':'evening'}{profile.name?', '+profile.name.split(' ')[0]:''}.</h2><p>What are you looking for today?</p>{promptsView()}</section>}
 {messages.map((m,i)=><section className={m.role} key={i}>{m.role==='assistant'&&<b className="logo"><i className="orb">Z</i>Zara AI</b>}<p>{m.content}</p>
 {m.items?.length?<Products items={m.items} {...productProps}/>:null}
 {m.role==='assistant'&&<div className="row"><small>{m.tools?.join(' · ')}</small><button aria-label="Copy reply" onClick={()=>navigator.clipboard.writeText(m.content).then(()=>say('Copied'))}><Copy/></button>
 {i===messages.length-1&&i>0&&<button disabled={busy} onClick={()=>ask(messages[i-1].content,messages.slice(0,i-1))}><RotateCcw/> Regenerate</button>}
 {m.items?.length?<button onClick={()=>ask('Check delivery options for these items in '+(profile.city||'Colombo'))}>Check delivery</button>:null}</div>}</section>)}
 {busy&&<div role="status"><i className="orb">Z</i> Waiting for Zara…<div className="skeleton"/></div>}<div ref={end}/></div></div>
 <div className="composer"><textarea aria-label="Ask Zara" ref={field} rows={1} maxLength={4000} value={input} placeholder={voice?'Listening…':'Ask Zara anything about shopping…'} onChange={e=>type(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();ask(input)}}}/>
 <button className={voice?'recording':''} onClick={talk} aria-label="Voice input"><Mic/></button><button className="cta" aria-label={busy?'Stop response':'Send message'} onClick={()=>busy?ctrl.current?.abort():ask(input)}>{busy?<Square/>:<ArrowUp/>}</button></div>
 <nav>{[0,2,3,4,5].map(i=>{const [label,Icon]=menu[i];return <button key={i} aria-label={label} onClick={()=>go(label)}><Icon/></button>})}</nav></div></main>}
 {notice&&<div role="status" className="toast">{notice}</div>}
 <dialog ref={dialog} onCancel={()=>open('')} aria-label={panel}><header><h3>{panel}</h3><button aria-label="Close" onClick={()=>open('')}><X/></button></header>
 {busy&&<p>Wait for Zara or stop the current response first.</p>}
 {panel==='Gift finder'&&<Finder ask={ask}/>}
 {panel==='Discover'&&promptsView()}
 {panel==='Search chats'&&<><input placeholder="Search saved messages" value={query} onChange={e=>filter(e.target.value)}/>{history.filter(c=>c.messages.some(m=>m.content.toLowerCase().includes(query.toLowerCase()))).map(c=><button key={c.id} onClick={()=>switchChat(c)}>{c.messages[0]?.content.slice(0,70)}</button>)}{!history.length&&<p>No saved chats yet.</p>}</>}
 {panel==='Wishlist'&&(wish.length?<Products items={wish} {...productProps}/>:<p>Tap a heart on a product to save it.</p>)}
 {panel==='Compare'&&<><p>Select two or three products using the columns icon.</p><input type="number" placeholder="Budget in LKR" value={budget} onChange={e=>limit(e.target.value)}/>
 {compare.map(p=><div className="line" key={keyOf(p)}>{p.image&&<img src={p.image} alt=""/>}<div>{p.name} · {lkr(p.price)}<p>{p.availability||'Stock unknown'} · {p.delivery||'Delivery unverified'} {budget&& (p.price<=Number(budget)?'· Within budget':'· Above budget')}</p></div><button aria-label="Remove" onClick={()=>pick(p)}><X/></button></div>)}
 {compare.length>1&&<><p>Lowest item price · {cheapest.name}</p><button onClick={()=>ask('Compare these products using verified information only and recommend one. '+compare.map(p=>p.name+' '+lkr(p.price)).join(', ')+(budget?' Budget Rs. '+budget:''))}>Ask Zara to compare</button></>}</>}
 {panel==='Cart'&&<>{!cart.length&&<p>Your cart is empty. Add a product from chat.</p>}{grouped.map(p=><div className="line" key={keyOf(p)}>{p.image&&<img src={p.image} alt=""/>}<div>{p.name} · {lkr(p.price)}<div className="row"><button onClick={()=>remove(p)}>−</button>{cart.filter(x=>same(p,x)).length}<button onClick={()=>add(p)}>+</button><button onClick={()=>{if(!wish.some(x=>same(x,p)))favorite(p);remove(p)}}>Save for later</button></div></div><button aria-label="Remove" onClick={()=>updateCart(cart.filter(x=>!same(x,p)))}><X/></button></div>)}
 <h3>Subtotal · {lkr(total)}</h3><p>Delivery charges are confirmed on Kapruka.</p><button className="cta" disabled={!cart.length||busy} onClick={()=>{link(null);number(null);open('Checkout')}}>Review checkout →</button></>}
 {panel==='Order history'&&(orders.length?orders.map(o=><button key={o.orderNumber} onClick={()=>ask('Track Kapruka order '+o.orderNumber)}>#{o.orderNumber} · {o.date} · {lkr(o.total)}</button>):<p>No saved orders on this device.</p>)}
 {panel==='Track order'&&<form onSubmit={e=>{e.preventDefault();ask('Track Kapruka order '+query)}}><input required placeholder="Order number" value={query} onChange={e=>filter(e.target.value)}/><button className="cta">Check delivery</button></form>}
 {panel==='Profile'&&<form onSubmit={e=>{e.preventDefault();save('profile',profile);open('');say('Profile saved on this device')}}>
 <label>Profile photo<input type="file" accept="image/*" onChange={e=>{const f=e.target.files?.[0];if(!f)return;if(f.size>600000){alert('Choose an image under 600 KB');return}const r=new FileReader();r.onload=()=>user(p=>({...p,photo:String(r.result)}));r.readAsDataURL(f)}}/></label>
 {(['name','city','phone','email','address'] as const).map(k=><label key={k}>{k}<input value={profile[k]||''} onChange={e=>user({...profile,[k]:e.target.value})}/></label>)}<button className="cta">Save on this device</button></form>}
 {panel==='Settings'&&<><p>Choose a language in the top bar. Chats, wishlist, cart and profile stay on this browser. Messages are processed by the AI service. Delivery details are shared for checkout.</p><button onClick={mode}>Switch theme</button><button onClick={()=>{if(confirm('Remove local chats, orders, profile and preferences?')){for(const k of ['chats','bag','profile','wish','order_history','language','light'])localStorage.removeItem('zara_'+k);location.reload()}}}>Clear personal data</button></>}
 </dialog>
 {panel==='Checkout'&&<CheckoutModal cart={cart} paymentLink={pay} orderNumber={order} isLoading={sending} onConfirm={checkout} onClose={()=>{if(!sending){if(order||pay)updateCart([]);open('')}}}/>}
 </div>
}
