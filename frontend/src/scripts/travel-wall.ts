import {wallCard} from './wall-card';
import type {Photo} from './api';

// Each cell contains a print in world space. The same projection drives drawing,
// hit testing, dragging and the flight that brings one print into focus.
type Camera = {x:number; y:number; z:number};
type Print = Camera & {index:number; w:number; h:number};
type Hit = {print:Print; x:number; y:number; w:number; h:number};
type FlightKind = 'focus'|'blank'|'touch-blank';
type Point = {x:number; y:number};
const cellWidth = 795;
const cellHeight = 605;
const layerGap = .91;
const depthScatter = .37;
const far = 3.65;
const near = .14;
const clamp = (value:number,min:number,max:number) => Math.max(min,Math.min(max,value));
const mix = (a:number,b:number,t:number) => a + (b-a)*t;
function noise(x:number,y:number,z:number,seed:number) {
  let h = Math.imul(x+seed,374761393) ^ Math.imul(y,668265263) ^ Math.imul(z,1274126177);
  h = Math.imul(h ^ (h >>> 13),1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function startTravelWall(root:HTMLElement, collection:Photo[]) {
  const list=root.querySelector<HTMLElement>('.wall-prints')!;
  for(const photo of collection){
    if(!photo.src || photo.width<=0 || photo.height<=0)continue;
    const link=document.createElement('a');
    link.href='/photos/'+encodeURIComponent(photo.slug)+'/';
    link.dataset.slug=photo.slug;
    link.dataset.id=photo.id;
    const image=new Image();
    image.width=photo.width; image.height=photo.height;
    image.alt=''; image.decoding='async'; image.src=photo.thumbnail?.src || photo.src;
    link.append(image,document.createTextNode(photo.title));
    list.append(link);
  }
  if(!list.childElementCount)return;
  root.hidden=false;
  const canvas = root.querySelector<HTMLCanvasElement>('canvas')!;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const links = Array.from(root.querySelectorAll<HTMLAnchorElement>('.wall-prints a'));
  if (!links.length) return;
  const cardSlot=root.querySelector<HTMLElement>('.wall-card')!;
  const card=wallCard(cardSlot);
  const photos = links.map(link=>link.querySelector('img')!);
  const aspectRatios = photos.map(img => Number(img.getAttribute('width')) / Number(img.getAttribute('height')));
  const title = root.querySelector<HTMLElement>('.wall-title')!;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const camera:Camera = {x:65,y:10,z:0};
  let target = {...camera};
  let selected:Print|null = null;
  const cruiseSpeed = .058;
  const depthGlideDamping = 1.4;
  // Only the background accumulates this extra travel while a photo is selected.
  let backgroundTravel = 0;
  function resumeBackgroundCamera() {
    camera.z+=backgroundTravel;
    backgroundTravel=0;
  }
  let departing: {source:Print; plane:Print; image:HTMLImageElement|null} | null = null;
  let flight: {start:Camera; planeZ:number; started:number; kind:FlightKind} | null = null;
  let highRes:HTMLImageElement|null = null;
  let vx = 0, vy = 0, vz = 0;
  let width = 1, height = 1, unit = 1;
  let visible = true, frame = 0, previousTime = 0;
  let hits:Hit[] = [];
  const pointers = new Map<number,Point>();
  let initial:Point = {x:0,y:0};
  let dragged = false, lastMove = 0;
  let touchAxis:'horizontal'|'depth'|null=null;
  let fromCard=false, pinched=false;
  let hover:Point|null = null;

  function printAt(col:number,row:number,layer:number):Print {
    const key = col*7 + row*17 + layer*19;
    // Offset alternate depth slices independently, including on the negative side of the origin.
    const index = ((key % photos.length)+photos.length)%photos.length;
    const ratio = aspectRatios[index];
    const size = 194 + 76*noise(col,row,layer,2);
    return {
      index, x:(col+(noise(col,row,layer,3)-.5)*.84)*cellWidth,
      y:(row+(noise(col,row,layer,5)-.5)*.84)*cellHeight,
      z:.85 + layer*layerGap + (2*noise(col,row,layer,7)-1)*depthScatter,
      w:size*Math.sqrt(ratio), h:size/Math.sqrt(ratio)
    };
  }
  // Prints are regenerated each frame. One photo can appear at several world positions.
  function isSelected(p:Print) {
    return selected !== null && p.x===selected.x && p.y===selected.y && p.z===selected.z;
  }
  function hitAt(p:Point) {
    for (let i=hits.length-1;i>=0;i--) {
      const h=hits[i];
      if(p.x>=h.x && p.x<=h.x+h.w && p.y>=h.y && p.y<=h.y+h.h) return h.print;
    }
    return null;
  }
  function closestInstance(index:number) {
    let best:Print|null=null, distance=Infinity;
    const center={...camera,z:camera.z+backgroundTravel};
    const col=Math.round(center.x/cellWidth), row=Math.round(center.y/cellHeight);
    const first=Math.ceil((center.z-.85+.4)/layerGap);
    for(let l=first;l<first+4;l++) for(let y=row-4;y<=row+4;y++) for(let x=col-4;x<=col+4;x++) {
      const p=printAt(x,y,l);
      if(p.index!==index) continue;
      const d=Math.hypot((p.x-center.x)/cellWidth,(p.y-center.y)/cellHeight,(p.z-center.z)*.3);
      if(d<distance){best=p;distance=d;}
    }
    return best!;
  }
  function focusCenterOffset() {
    const top=canvas.getBoundingClientRect().top;
    return clamp(innerHeight/2-top-height/2,-height*.07,height*.07);
  }
  function focusTarget(p:Print):Camera {
    const availableHeight = Math.min(height*.84,innerHeight*.75);
    const distance=Math.max(unit*p.w/(width*.87),unit*p.h/availableHeight,near+.025);
    return {x:p.x,y:p.y-focusCenterOffset()*distance/unit,z:p.z-distance};
  }
  function startFlight(destination:Camera,planeZ:number,kind:FlightKind='focus') {
    target=destination;
    flight={start:{...camera},planeZ,started:performance.now(),kind};
    vx=vy=vz=0;
    wake();
  }
  function focus(p:Print) {
    if(!p) return;
    resumeBackgroundCamera();
    departing=null;
    card.select(links[p.index],photos[p.index]);
    selected=p;
    startFlight(focusTarget(p),p.z);
    title.textContent=links[p.index].textContent?.trim() || '';
    highRes=new Image(); highRes.decoding='async';
    highRes.onload=wake;
    highRes.src='/media/'+encodeURIComponent(links[p.index].dataset.id!)+'/1600.webp';
    canvas.focus({preventScroll:true});
    wake();
  }
  function unfocus() {
    if(!selected && !flight)return;
    resumeBackgroundCamera();
    card.clear();
    title.textContent='';
    target={...camera};
    selected=null; flight=null; highRes=null; vx=vy=0;
    canvas.focus({preventScroll:true}); wake();
  }
  function flyToBlank(point:Point,touch:boolean) {
    const sceneZ=camera.z+backgroundTravel;
    // The imaginary print grows sevenfold as the camera crosses at least two layers.
    const travel=layerGap+Math.max(layerGap,selected ? selected.z+near-sceneZ : 0);
    const depth=travel*7/6;
    // The wall has drifted behind the held card. Release it at its displayed depth.
    if(selected)departing={source:selected,plane:{...selected,z:selected.z+backgroundTravel},image:highRes};
    unfocus();
    startFlight({
      x:camera.x+(point.x-width/2)*depth/unit,
      y:camera.y+((point.y-height/2)*depth-focusCenterOffset()*(depth-travel))/unit,
      z:sceneZ+travel
    },sceneZ+depth,touch ? 'touch-blank' : 'blank');
  }
  function draw() {
    if (!ctx) return;
    const batch:Print[]=[];
    const sceneZ=camera.z+backgroundTravel;
    if(departing && departing.plane.z-sceneZ<near)departing=null;
    const first=Math.floor((sceneZ+near-.85)/layerGap)-1;
    const last=Math.ceil((sceneZ+far-.85)/layerGap)+1;
    for(let l=first;l<=last;l++) {
      const depth=.85+l*layerGap-sceneZ;
      if(depth<near-depthScatter || depth>far+depthScatter)continue;
      const spanX=width*(depth+depthScatter)/(2*unit)+cellWidth;
      const spanY=height*(depth+depthScatter)/(2*unit)+cellHeight;
      for(let y=Math.floor((camera.y-spanY)/cellHeight);y<=Math.ceil((camera.y+spanY)/cellHeight);y++)
        for(let x=Math.floor((camera.x-spanX)/cellWidth);x<=Math.ceil((camera.x+spanX)/cellWidth);x++){
          const p=printAt(x,y,l);
          if(departing && p.x===departing.source.x && p.y===departing.source.y && p.z===departing.source.z)continue;
          if(p.z-sceneZ>=near && p.z-sceneZ<=far && !isSelected(p))batch.push(p);
        }
    }
    if(departing)batch.push(departing.plane);
    if(selected && selected.z-camera.z>=near && selected.z-camera.z<=far)batch.push(selected);
    // Once the flight has nearly settled, keep the inspected photograph unobstructed.
    const inFocus = selected && Math.abs(camera.z-target.z)<.045 && Math.hypot(camera.x-target.x,camera.y-target.y)<12;
    batch.sort((a,b)=> inFocus && isSelected(a)!==isSelected(b) ? Number(isSelected(a))-Number(isSelected(b)) : b.z-a.z);
    if(!inFocus || flight)cardSlot.hidden=true;
    hits=[]; ctx.clearRect(0,0,width,height);
    for(const p of batch) {
      const chosen=isSelected(p);
      const d=p.z-(chosen ? camera.z : sceneZ), scale=unit/d;
      const w=p.w*scale,h=p.h*scale;
      const x=width/2+(p.x-camera.x)*scale-w/2, y=height/2+(p.y-camera.y)*scale-h/2;
      if(x+w<0||x>width||y+h<0||y>height)continue;
      const detail=chosen ? highRes : p===departing?.plane ? departing.image : null;
      const image=detail?.complete && detail.naturalWidth ? detail : photos[p.index];
      if(!image.complete || !image.naturalWidth)continue;
      const entrance=clamp((far-d)/.4,0,1),exit=clamp((d-near)/.24,0,1);
      const alpha=chosen ? 1 : entrance*exit*(1-.53*clamp((d-1.15)/2.4,0,1));
      if(alpha<.02)continue;
      if(chosen && !flight && inFocus){
        // The DOM card handles its own transformed faces and pointer events.
        card.place(x,y,w,h,image);
        continue;
      }
      ctx.globalAlpha=alpha;
      if(!chosen && d<.52)ctx.filter='blur('+Math.min(7,(.52-d)*18)+'px)';
      ctx.drawImage(image,x,y,w,h);
      if(!chosen && d<.52)ctx.filter='none';
      if(alpha>.22)hits.push({print:p,x,y,w,h});
    }
    ctx.globalAlpha=1;
    const hovered=hover && hitAt(hover);
    canvas.toggleAttribute('data-hit',!!hovered && !isSelected(hovered));
  }
  function tick(now:number) {
    frame=0;
    const dt=previousTime? Math.min(.05,(now-previousTime)/1000) : 1/60;
    previousTime=now;
    if(!selected && !flight) {
      if(!pointers.size) {
        const damping=2.38;
        const friction=Math.exp(-damping*dt);
        const travel=(1-friction)/damping;
        target.x+=vx*travel; target.y+=vy*travel;
        vx*=friction;vy*=friction;
        if(vz){
          const decay=Math.exp(-depthGlideDamping*dt);
          target.z+=vz*(1-decay)/depthGlideDamping;
          vz*=decay;
          if(Math.abs(vz)<.002)vz=0;
        }
      }
      if(!reduce.matches && !pointers.size)target.z+=dt*cruiseSpeed;
    }
    if(selected && !reduce.matches)backgroundTravel+=dt*cruiseSpeed;
    if(flight){
      const touchPass=flight.kind==='touch-blank', mousePass=flight.kind==='blank';
      const duration=touchPass ? 1120 : mousePass ? 1390 : 1170;
      const phase=reduce.matches ? 1 : clamp((now-flight.started)/duration,0,1);
      // Ease the on-screen displacement into and out of the pass, independent of depth.
      const u=touchPass ? phase**.94 : mousePass ? phase**1.17 : phase;
      const progress=mousePass ? u*u*u*(10-15*u+6*u*u) : u*u*(3-2*u);
      const depthStart=flight.planeZ-flight.start.z, depthEnd=flight.planeZ-target.z;
      // Interpolate projected size and center. A linear camera move would accelerate
      // near the picture and give distant prints a different timing curve.
      const t=depthStart>near ? progress*depthStart/mix(depthEnd,depthStart,progress) : progress;
      camera.x=mix(flight.start.x,target.x,t);
      camera.y=mix(flight.start.y,target.y,t);
      camera.z=mix(flight.start.z,target.z,t);
      if(phase===1)flight=null;
    }else{
      const rate=pointers.size ? 4.55 : 5.5;
      const t=reduce.matches ? 1 : 1-Math.exp(-rate*dt);
      camera.x=mix(camera.x,target.x,t);camera.y=mix(camera.y,target.y,t);
      const followingSwipe=touchAxis==='depth' && (pointers.size>0 || vz!==0);
      const zBlend=followingSwipe && !reduce.matches ? 1-Math.exp(-19*dt) : t;
      camera.z=mix(camera.z,target.z,zBlend);
    }
    const unsettled=Math.abs(camera.x-target.x)+Math.abs(camera.y-target.y)+100*Math.abs(camera.z-target.z)>.028;
    draw();
    if(flight || !reduce.matches || unsettled || Math.abs(vx)+Math.abs(vy)>1)wake();
  }
  function wake() {
    if(visible&&!document.hidden&&!frame)frame=requestAnimationFrame(tick);
  }
  function resize() {
    width=canvas.clientWidth;height=canvas.clientHeight;
    unit=Math.max(.64,Math.min(width/1100,height/720));
    const ratio=Math.min(devicePixelRatio||1,2);
    canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
    ctx!.setTransform(ratio,0,0,ratio,0,0);
    if(selected)target=focusTarget(selected);
    wake();
  }
  function local(e:PointerEvent):Point {
    const rect=canvas.getBoundingClientRect();
    return {x:e.clientX-rect.left,y:e.clientY-rect.top};
  }
  function zoom(delta:number) {
    unfocus();
    target.z+=delta;
    wake();
  }
  function pairDistance() {
    const [a,b]=pointers.values();
    return a&&b?Math.hypot(a.x-b.x,a.y-b.y):0;
  }
  root.addEventListener('pointerdown',e=>{
    const element=e.target as Element;
    const cardTouch=e.pointerType==='touch' && cardSlot.contains(element);
    if(e.button!==0 || (element!==canvas && !cardTouch))return;
    const rear=element.closest<HTMLElement>('.flip-back');
    if(cardTouch && (element.closest('.flip-actions') || (rear && rear.scrollHeight>rear.clientHeight+1)))return;
    const pos=local(e);
    if(!pointers.size && vz){target.z=camera.z;vz=0;}
    if(!pointers.size){initial=pos;dragged=false;touchAxis=null;pinched=false;fromCard=cardTouch;lastMove=performance.now();vx=vy=0;}
    pointers.set(e.pointerId,pos);
    if(pointers.size>1){
      pinched=dragged=true;
      for(const id of pointers.keys())canvas.setPointerCapture(id);
    }else if(!cardTouch)canvas.setPointerCapture(e.pointerId);
    wake();
  });
  root.addEventListener('pointermove',e=>{
    const pos=local(e), prev=pointers.get(e.pointerId);
    hover=pos;
    if(!prev){wake();return;}
    const gap=pairDistance();pointers.set(e.pointerId,pos);
    if(gap>0){vz=0;zoom(Math.log(Math.max(1,pairDistance())/gap)*1.35);dragged=true;return;}
    if(pinched)return;
    if(!dragged&&Math.hypot(pos.x-initial.x,pos.y-initial.y)<5)return;
    if(e.pointerType==='touch'){
      touchAxis??=Math.abs(pos.y-initial.y)>Math.abs(pos.x-initial.x)?'depth':'horizontal';
      if(touchAxis==='depth'){
        if(!dragged)canvas.setPointerCapture(e.pointerId);
        dragged=true;
        const delta=(prev.y-pos.y)*2/height;
        const dt=clamp((e.timeStamp-lastMove)/1000,.008,.08);
        zoom(delta);
        // Keep the glide bounded even when the last touch sample is very small or very fast.
        vz=mix(vz,clamp(delta/dt*.4,-.64,.64),1-Math.exp(-22*dt));
        lastMove=e.timeStamp;
        return;
      }
      // The selected card owns the horizontal flip, the wall owns horizontal panning.
      if(fromCard)return;
    }
    unfocus();
    dragged=true;
    canvas.classList.add('is-dragging');
    const dx=-(pos.x-prev.x)/unit,dy=e.pointerType==='touch'?0:-(pos.y-prev.y)/unit;
    const now=performance.now(),dt=clamp((now-lastMove)/1000,.008,.08);
    target.x+=dx; target.y+=dy;
    const blend=1-Math.exp(-24*dt);
    vx=mix(vx,clamp(dx/dt,-1900,1900),blend);vy=mix(vy,clamp(dy/dt,-1900,1900),blend);
    lastMove=now;wake();
  });
  function release(e:PointerEvent) {
    if(!pointers.delete(e.pointerId))return;
    if(pointers.size)return;
    canvas.classList.remove('is-dragging');
    if(e.type!=='pointerup'||reduce.matches||e.timeStamp-lastMove>100)vx=vy=vz=0;
    if(!fromCard&&!dragged&&e.type==='pointerup'){
      const point=local(e);
      const p=hitAt(point);
      if(!p)flyToBlank(point,e.pointerType==='touch');
      else if(!isSelected(p))focus(p);
    }
    wake();
  }
  root.addEventListener('pointerup',release);
  root.addEventListener('pointercancel',release);
  canvas.addEventListener('lostpointercapture',release);
  canvas.addEventListener('pointerleave',()=>{hover=null;wake();});
  function wheel(e:WheelEvent) {
    e.preventDefault();vz=0;
    if(e.shiftKey||Math.abs(e.deltaX)>Math.abs(e.deltaY)){
      unfocus();
      target.x+=(e.deltaX||e.deltaY)/unit;wake();
    }else {
      const amount = e.deltaY * (e.deltaMode===1 ? 16 : e.deltaMode===2 ? height : 1);
      zoom(clamp(amount * (e.ctrlKey ? -.012 : .0024),-1,1));
    }
  }
  canvas.addEventListener('wheel',wheel,{passive:false});
  cardSlot.addEventListener('wheel',wheel,{passive:false});
  canvas.addEventListener('keydown',e=>{
    const axes:Record<string,Point>={ArrowLeft:{x:-1,y:0},ArrowRight:{x:1,y:0},ArrowUp:{x:0,y:-1},ArrowDown:{x:0,y:1}};
    if(axes[e.key]){
      e.preventDefault();vz=0;unfocus();
      target.x+=axes[e.key].x*220;target.y+=axes[e.key].y*170;wake();
    }else if(e.key==='Enter'||e.key===' '){
      e.preventDefault();if(selected)unfocus();else {
        let nearest:Hit|undefined;
        let best=Infinity;
        for(const hit of hits){
          const d=Math.hypot(hit.x+hit.w/2-width/2,hit.y+hit.h/2-height/2);
          if(d<best){best=d;nearest=hit;}
        }
        if(nearest)focus(nearest.print);
      }
    }
  });
  root.addEventListener('keydown',e=>{if(e.key==='Escape'&&(selected||flight)){e.preventDefault();unfocus();}});
  links.forEach((link,i)=>{
    link.addEventListener('focus',()=>focus(closestInstance(i)));
  });
  reduce.addEventListener('change',()=>{vx=vy=vz=0;wake();});
  canvas.hidden=false;root.classList.add('is-live');
  // The canvas has its own keyboard navigation. The full list stays available to screen readers.
  links.forEach(link=>{link.tabIndex=-1;});
  photos.forEach(img=>{if(!img.complete)img.addEventListener('load',wake,{once:true});});
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;previousTime=0;wake();}).observe(canvas);
  document.addEventListener('visibilitychange',()=>{previousTime=0;wake();});
  resize();
}
