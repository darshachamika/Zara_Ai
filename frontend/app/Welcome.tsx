'use client'
import {useEffect,useRef} from 'react'
import {Gift, ShoppingBag, Truck, Package, Languages, Mic, ArrowUpRight, Moon, Sun} from 'lucide-react'
export function Birth(){
 const ref=useRef<HTMLCanvasElement>(null)
 useEffect(()=>{
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return
  const canvas=ref.current!, c=canvas.getContext('2d')!
  const w=canvas.width=innerWidth,h=canvas.height=innerHeight,t=performance.now()
  const stars=Array.from({length:400},()=>[Math.random()*w,Math.random()*h,Math.random()*Math.PI*2,Math.random()*30])
  let id=0
  function draw(now:number){
   const f=Math.min(1,(now-t)/1300),k=1-(1-f)**3
   c.clearRect(0,0,w,h);c.fillStyle='#8ce7ff';c.strokeStyle='#308aff40'
   stars.forEach(([x,y,a,r])=>{
    const X=x*(1-k)+(w/2+Math.cos(a+now/1100)*(76+r))*k,Y=y*(1-k)+(h/2-18+Math.sin(a+now/1100)*(76+r))*k
    c.fillRect(X,Y,1.6,1.6);c.beginPath();c.moveTo(X,Y);c.lineTo(X+10*Math.sin(a),Y+12*Math.cos(a));c.stroke()
   })
   if(now-t<2500)id=requestAnimationFrame(draw)
  }
  id=requestAnimationFrame(draw);return()=>cancelAnimationFrame(id)
 },[])
 return <div className="birth" aria-hidden><canvas ref={ref}/><b className="orb">Z</b><strong>ZARA AI</strong></div>
}
export const features=[
 ['Smart shopping','Find products within your budget.',ShoppingBag],
 ['Gift finder','Match the person and the occasion.',Gift],
 ['Delivery','Check a city, date and delivery fee.',Truck],
 ['Track orders','Look up an existing order.',Package],
 ['Languages','English, සිංහල or Singlish.',Languages],
 ['Voice search','Speak your request on supported devices.',Mic]
] as const
export default function Welcome({start,light,toggle}:{start:(n:number)=>void,light:boolean,toggle:()=>void}){
 return <main className="welcome"><header><b className="logo"><i className="orb">Z</i>Zara AI</b><button onClick={toggle} aria-label="Switch theme">{light?<Moon/>:<Sun/>}</button><button className="cta" onClick={()=>start(0)}>Start shopping <ArrowUpRight/></button></header>
 <section className="hero"><div><small>AI SHOPPING • SRI LANKA</small><h1>Shop smarter.<br/><em>In your language.</em></h1><p>Find gifts, compare prices and check delivery on Kapruka. Ask Zara in English, සිංහල or Singlish.</p>
 <div className="row"><button className="cta" onClick={()=>start(0)}>Start shopping <ArrowUpRight/></button><button onClick={()=>document.getElementById('features')?.scrollIntoView({behavior:'smooth'})}>Explore features ↓</button></div></div>
 <img className="art" src="/zara-art.svg" alt="Zara’s blue orb with a shopping bag, headphones and a wrapped gift"/></section>
 <section id="features"><small>WHAT ZARA CAN DO</small><h2>From first idea to delivery</h2><div className="features">{features.map(([name,desc,Icon],i)=><button key={name} onClick={()=>start(i)}><Icon/><strong>{name}</strong>{desc}</button>)}</div></section><footer>Independent shopping assistant · Check final prices and payment details on Kapruka.</footer></main>
}
