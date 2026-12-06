// Position is measured in frames. The same fractional value drives rotation and cover selection.
export function mountAlbumWheel(
  screen:HTMLElement, reel:HTMLElement, slides:HTMLElement[], thumbs:HTMLButtonElement[], arrows:HTMLButtonElement[],
  count:number, flank:number, initial:number, mark:(slot:number)=>void
){
  const deck=reel.closest<HTMLElement>('.tray-deck')!;
  deck.classList.add('has-wheel');
  const wrap=(i:number)=>(i%count+count)%count;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const radians=5*Math.PI/180;
  let pitch=70,halfWidth=0,phase=initial,velocity=0,target=initial,raf=0,lastTime=0,coasting=false;
  let press:{surface:HTMLElement;id:number;x:number;y:number;phase:number;unit:number;lastX:number;lastT:number;drag:boolean}|null=null;
  let suppressClick=false;
  let shown:number[]=[];
  function paint(){
    const center=flank+wrap(phase);
    const first=Math.floor(phase),fraction=phase-first;
    const pair=fraction===0?[first]:[first,first+1];
    const slots=pair.map(i=>flank+wrap(i));
    for(const old of shown)if(!slots.includes(old))delete slides[old].dataset.visible;
    slots.forEach((slot,k)=>{
      const slide=slides[slot];
      slide.dataset.visible='';
      slide.style.transform='translate3d('+((pair[k]-phase)*100)+'%,0,0)';
    });
    shown=slots;
    for(let slot=0;slot<thumbs.length;slot++){
      const button=thumbs[slot],distance=slot-center,angle=distance*radians,radius=pitch/radians;
      const visible=Math.abs(distance)<halfWidth/pitch+1.2;
      if(button.hidden===visible)button.hidden=!visible;
      if(visible){
        const img=button.querySelector('img');
        if(img?.dataset.src){
          img.loading='eager';img.srcset=img.dataset.srcset!;img.src=img.dataset.src;
          delete img.dataset.src;delete img.dataset.srcset;
        }
      }
      if(visible)button.style.transform='translate('+Math.sin(angle)*radius+'px,'+(1-Math.cos(angle))*radius+'px) rotate('+distance*5+'deg)';
    }
    mark(flank+wrap(Math.round(phase)));
  }
  function stop(){cancelAnimationFrame(raf);raf=0;coasting=false;velocity=0}
  function tick(time:number){
    const dt=Math.min(48,time-lastTime);lastTime=time;
    if(coasting){
      const decay=Math.exp(-dt/375);
      phase+=velocity*375*(1-decay);velocity*=decay;
      if((target-phase)*Math.sign(velocity)<.55||Math.abs(velocity)*pitch<.13)coasting=false;
    }else{
      // A critically damped return lands on the selected album without exposing
      // the next cover again at the end of the gesture.
      const rate=.016,offset=phase-target,decay=Math.exp(-rate*dt);
      const toward=Math.sign(-offset);
      const entry=toward*Math.max(0,Math.min(velocity*toward,rate*Math.abs(offset)));
      const term=entry+rate*offset;
      phase=target+(offset+term*dt)*decay;
      velocity=(entry-rate*term*dt)*decay;
      if(Math.abs(phase-target)<.002&&Math.abs(velocity)<.00004){
        phase=wrap(target);stop();paint();return;
      }
    }
    paint();raf=requestAnimationFrame(tick);
  }
  function animate(){
    if(reduced.matches||count===1){stop();phase=wrap(target);paint();return}
    lastTime=performance.now();cancelAnimationFrame(raf);raf=requestAnimationFrame(tick);
  }
  function to(index:number){
    clearTimeout(wheelTimer);stop();target=index;animate();
  }
  const abort=new AbortController(),signal=abort.signal;
  function cancelPress(){
    if(!press)return;
    const {surface,id}=press;
    press=null;
    if(surface.hasPointerCapture(id))surface.releasePointerCapture(id);
    to(Math.round(phase));
  }
  window.addEventListener('blur',cancelPress,{signal});
  window.addEventListener('pointerover',e=>{
    if(press?.id===e.pointerId&&e.pointerType==='mouse'&&!(e.buttons&1))cancelPress();
  },{signal});
  for(const surface of [reel,screen]){
    const cover=surface===screen;
    surface.addEventListener('pointerdown',e=>{
      if(!e.isPrimary||e.button!==0||count===1)return;
      clearTimeout(wheelTimer);stop();suppressClick=false;
      press={surface,id:e.pointerId,x:e.clientX,y:e.clientY,phase,unit:cover?screen.clientWidth:pitch,lastX:e.clientX,lastT:e.timeStamp,drag:false};
    },{signal});
    surface.addEventListener('pointermove',e=>{
      if(!press||press.surface!==surface||press.id!==e.pointerId)return;
      if(e.pointerType==='mouse'&&!(e.buttons&1)){cancelPress();return}
      const dx=e.clientX-press.x,dy=e.clientY-press.y;
      if(!press.drag){
        if(Math.abs(dy)>6&&Math.abs(dy)>Math.abs(dx)){press=null;to(Math.round(phase));return}
        if(Math.abs(dx)<4)return;
        surface.setPointerCapture(e.pointerId);press.drag=true;suppressClick=true;
      }
      const elapsed=Math.max(1,e.timeStamp-press.lastT);
      const speed=(press.lastX-e.clientX)/press.unit/elapsed;
      velocity+=(speed-velocity)*(1-Math.exp(-elapsed/40));
      phase=press.phase-dx/press.unit;press.lastX=e.clientX;press.lastT=e.timeStamp;paint();
    },{signal});
    const end=(e:PointerEvent)=>{
      if(!press||press.surface!==surface||e.pointerId!==press.id)return;
      if(e.type!=='pointerup'){cancelPress();return}
      const dragged=press.drag;
      velocity*=Math.exp(-Math.max(0,e.timeStamp-press.lastT-30)/55);
      const origin=press.phase;press=null;
      if(!dragged)velocity=0;
      target=Math.round(phase);
      if(cover&&dragged){
        const travel=phase-origin;
        target=Math.round(phase+Math.max(-.6,Math.min(.6,velocity*160)));
        if(Math.abs(travel)>.25&&target===Math.round(origin))target+=Math.sign(travel);
      }
      if(!cover&&dragged&&!reduced.matches){
        const travel=Math.min(12,Math.max(-12,velocity*335));
        target=Math.round(phase+travel);
        coasting=Math.abs(target-phase)>.55;
        if(coasting&&Math.abs(velocity)*pitch>.38)velocity*=1.16;
      }
      animate();
    };
    surface.addEventListener('pointerup',end,{signal});surface.addEventListener('pointercancel',end,{signal});
    surface.addEventListener('lostpointercapture',e=>{if(e.target===surface)end(e)},{signal});
    surface.addEventListener('click',e=>{if(suppressClick){e.preventDefault();e.stopPropagation();suppressClick=false}}, {capture:true,signal});
    surface.addEventListener('pointerleave',e=>{if(press&&!press.drag&&e.pointerType==='mouse'){press=null;to(Math.round(phase))}},{signal});
  }
  let wheelTimer=0;
  reel.addEventListener('wheel',e=>{
    if(count<2||e.ctrlKey)return;
    e.preventDefault();stop();
    const delta=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;
    phase+=delta*(e.deltaMode===1?16:e.deltaMode===2?reel.clientWidth:1)/pitch;paint();
    clearTimeout(wheelTimer);wheelTimer=window.setTimeout(()=>to(Math.round(phase)),100);
  },{passive:false,signal});
  thumbs.forEach((button,slot)=>{button.tabIndex=-1;button.onclick=()=>to(phase+slot-flank-wrap(phase))});
  arrows.forEach(button=>button.onclick=()=>to((raf&&!coasting?target:Math.round(phase))+Number(button.dataset.step)));
  deck.addEventListener('keydown',e=>{
    if(e.altKey||e.metaKey||e.ctrlKey||!['Home','End','ArrowLeft','ArrowRight'].includes(e.key))return;
    e.preventDefault();to(e.key==='Home'?0:e.key==='End'?count-1:Math.round(phase)+(e.key==='ArrowRight'?1:-1));
  },{signal});
  function resize(){
    halfWidth=reel.clientWidth/2;pitch=halfWidth<=280?70:86;paint();
  }
  resize();const observer=new ResizeObserver(resize);observer.observe(reel);
  return ()=>{stop();clearTimeout(wheelTimer);abort.abort();observer.disconnect()};
}
