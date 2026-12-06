import coastline from '../data/atlas-land.json';

export type AtlasPlace = {label:string; name:string; longitude:number; latitude:number; image:string};

// Coastline from Natural Earth 1:110m land, public domain. Coordinates are lon / -lat.
export function photoAtlas(root:HTMLElement, select:(label:string)=>void) {
  const canvas=root.querySelector('canvas')!;
  const pins=root.querySelector<HTMLElement>('.atlas-pins')!;
  const land=new Path2D(coastline.path);
  let places:AtlasPlace[]=[], active='';
  function draw() {
    const w=root.clientWidth,h=root.clientHeight,ctx=canvas.getContext('2d');
    if(!w||!h||!ctx)return;
    const ratio=Math.min(devicePixelRatio||1,2);
    canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
    ctx.setTransform(ratio,0,0,ratio,0,0);
    const xs=places.map(p=>p.longitude),ys=places.map(p=>p.latitude);
    const west=xs.length?Math.min(...xs):70,east=xs.length?Math.max(...xs):150;
    const south=ys.length?Math.min(...ys):5,north=ys.length?Math.max(...ys):55;
    const cos=Math.max(.2,Math.cos((north+south)*Math.PI/360));
    const compact=h<320;
    const scale=Math.min((w-(compact?72:138))/Math.max(14,(east-west)*cos),(h-(compact?76:160))/Math.max(12,north-south));
    if(scale<=0)return;
    const sx=scale*cos, ox=w/2-(east+west)*sx/2, oy=h/2+(compact?12:17)+(north+south)*scale/2;
    const theme=getComputedStyle(root);
    ctx.fillStyle=theme.getPropertyValue('--atlas-water');ctx.fillRect(0,0,w,h);
    ctx.save();ctx.translate(ox,oy);ctx.scale(sx,scale);
    ctx.fillStyle=theme.getPropertyValue('--atlas-land');ctx.fill(land,'evenodd');
    ctx.strokeStyle=theme.getPropertyValue('--atlas-coast');ctx.lineWidth=.85/scale;ctx.stroke(land);ctx.restore();
    ctx.beginPath();
    const step=scale>12?5:10;
    for(let lon=-180;lon<=180;lon+=step){const x=ox+lon*sx;ctx.moveTo(x,0);ctx.lineTo(x,h)}
    for(let lat=-80;lat<=80;lat+=step){const y=oy-lat*scale;ctx.moveTo(0,y);ctx.lineTo(w,y)}
    ctx.strokeStyle=theme.getPropertyValue('--atlas-grid');ctx.lineWidth=.65;ctx.setLineDash([2,4]);ctx.stroke();ctx.setLineDash([]);
    const occupied:Array<{x:number;y:number}>=[], fragment=document.createDocumentFragment();
    const ordered=active?[...places].sort((a,b)=>Number(b.label===active)-Number(a.label===active)):places;
    for(const place of ordered){
      const x=ox+place.longitude*sx,y=oy-place.latitude*scale;
      ctx.fillStyle=theme.getPropertyValue('--atlas-ink');ctx.beginPath();ctx.arc(x,y,2.6,0,2*Math.PI);ctx.fill();
      const crowded=occupied.some(p=>Math.abs(x-p.x)<(compact?68:96)&&Math.abs(y-p.y)<(compact?41:72));
      if(!crowded)occupied.push({x,y});
      const button=document.createElement('button');button.type='button';button.className=crowded?'atlas-dot':'atlas-pin';
      button.dataset.place=place.label;button.setAttribute('aria-label',place.name);button.title=place.name;
      button.style.left=x+'px';button.style.top=y+'px';button.setAttribute('aria-pressed',String(place.label===active));
      if(!crowded){
        const img=new Image();img.src=place.image;img.alt='';img.decoding='async';
        button.append(img);
      }
      const label=document.createElement('span');label.textContent=place.name;
      button.append(label);fragment.append(button);
    }
    pins.replaceChildren(fragment);
  }
  pins.addEventListener('click',event=>{
    const button=(event.target as Element).closest<HTMLButtonElement>('button[data-place]');
    if(button)select(button.dataset.place!);
  });
  new ResizeObserver(draw).observe(root);
  new MutationObserver(draw).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
  return {setPlaces(next:AtlasPlace[]){places=next;draw()},highlight(label:string){if(label!==active){active=label;draw()}}};
}
