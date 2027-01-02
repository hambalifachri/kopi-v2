(() => {
 const bar=document.querySelector('[data-today-orders]');
 if(!bar||window.CHECKOUT_SERVICE_MODE)return;
 const track=bar.querySelector('[data-today-track]'),description=bar.querySelector('[data-today-description]'),toggle=bar.querySelector('[data-today-pause]');
 const today=()=>new Date(Date.now()+7*3600000).toISOString().slice(0,10);
 let busy=false,day=null,signature='',received=0,paused=false;
 toggle.addEventListener('click',()=>{paused=!paused;bar.classList.toggle('is-paused',paused);toggle.setAttribute('aria-pressed',String(paused));toggle.setAttribute('aria-label',paused?'Jalankan teks pesanan':'Jeda teks pesanan');toggle.textContent=paused?'▶':'Ⅱ';});
 function hideOld(){if(day!==today()||Date.now()-received>180000)bar.hidden=true;}
 async function refresh(){
  hideOld();if(busy||document.hidden)return;busy=true;
  try{
   const response=await fetch('/api/today-orders?v=2',{signal:AbortSignal.timeout(6500)});
   if(!response.ok)throw Error('Unavailable');
   const data=await response.json();
   if(data.day!==today()||!Array.isArray(data.orders))throw Error('Wrong day');
   const orders=data.orders.slice(0,20).filter(row=>typeof row.name==='string'&&typeof row.outlet==='string'&&row.name&&row.outlet&&/^([01]\d|2[0-3])\.[0-5]\d$/.test(row.time));
   if(!orders.length){bar.hidden=true;return;}
   day=data.day;received=Date.now();
   const next=JSON.stringify(orders);
   if(next!==signature){
    signature=next;track.replaceChildren();
    for(let copy=0;copy<2;copy++){
     const group=document.createElement('span');group.className='today-orders__group';
     for(const row of orders){const item=document.createElement('span');item.className='today-orders__item';const name=document.createElement('strong');name.textContent=(row.name.match(/^\p{L}\p{M}*/u)?.[0]||'')+'***';item.append(name,document.createTextNode(' · '+row.time+' WIB · '+row.outlet));group.append(item);}
     track.append(group);
    }
    track.style.setProperty('--ticker-seconds',Math.max(25,Math.min(150,orders.reduce((n,row)=>n+row.name.length+row.outlet.length,0)/7))+'s');
    description.textContent='Pesanan hari ini: '+orders.map(row=>(row.name.match(/^\p{L}\p{M}*/u)?.[0]||'')+'*** pukul '+row.time+' WIB di '+row.outlet).join('; ')+'.';
   }
   bar.hidden=false;
  }catch{hideOld();}finally{busy=false;}
 }
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
 setInterval(refresh,60000);setInterval(hideOld,1000);refresh();
})();
