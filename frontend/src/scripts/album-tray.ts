import {mountAlbumWheel} from './album-wheel';
import {api, escaped, type Album, type Photo} from './api';
import {albumFacts} from './collection-details';

type AlbumPage = {album:Album;photos:Photo[];total:number};
type Frame = {photo:Photo|null; title:string; facts:string; note?:string; href?:string};
const byId=(id:string)=>document.getElementById(id)!;
const number=(index:number)=>String(index).padStart(2,'0');
const words=['上一项','下一项','打开相册','放大照片','选取照片','选取相册'];
function photoImage(photo:Photo|null,thumb:boolean,first:boolean,defer=false){
  if(!photo)return '<span class="tray-blank">'+escaped('暂无公开作品')+'</span>';
  const source=thumb?(photo.thumbnail||photo):photo;
  const src=defer?'data-src':'src',srcset=defer?'data-srcset':'srcset';
  return '<img '+src+'="'+escaped(source.src)+'" '+srcset+'="'+escaped(source.srcset)+'" sizes="'+(thumb?'84px':'(max-width: 700px) 94vw, 960px')+'" loading="'+(first?'eager':'lazy')+'" decoding="async" draggable="false" alt="'+escaped(thumb?'':photo.alt||photo.title)+'">';
}

// Native scroll snapping supplies touch momentum for both the slide and the thumb strip.
function mountTray(frames:Frame[], initial:number, detail:boolean, change:(index:number)=>void, open:(index:number)=>void){
  const root=byId('album-content');
  if(!frames.length){
    root.innerHTML='<p class="tray-empty">'+escaped((detail?'这本相册暂时没有公开作品。':'这个分类还没有公开相册。'))+'</p>';
    return ()=>{};
  }
  root.innerHTML='<div class="tray-deck"><div class="tray-screen" tabindex="0"></div><div class="tray-line"><span class="tray-count"></span><div class="tray-caption" aria-live="polite"><h2></h2><p></p></div><div class="tray-arrows"><button type="button" data-step="-1" aria-label="'+words[0]+'">←</button><button type="button" data-step="1" aria-label="'+words[1]+'">→</button></div></div><div class="tray-track"><div class="tray-reel" aria-label="'+words[detail?4:5]+'" role="group"></div></div><p class="tray-note" hidden></p></div>';
  const screen=root.querySelector<HTMLElement>('.tray-screen')!, reel=root.querySelector<HTMLElement>('.tray-reel')!;
  const count=root.querySelector('.tray-count')!,title=root.querySelector('h2')!,facts=root.querySelector('.tray-caption p')!,note=root.querySelector<HTMLElement>('.tray-note')!;
  const arrows=Array.from(root.querySelectorAll<HTMLButtonElement>('[data-step]'));
  const countFrames=frames.length;
  const flank=detail||countFrames<2?0:Math.min(8,countFrames);
  const indices=Array.from({length:countFrames+2*flank},(_,slot)=>(slot-flank+countFrames)%countFrames);
  screen.innerHTML=indices.map((i,slot)=>{
    const f=frames[i];
    const picture=photoImage(f.photo,false,slot===initial+flank,!detail&&slot!==initial+flank);
    const label=escaped((detail?words[3]:words[2])+' · '+f.title);
    const inside=detail?picture:'<span class="tray-mount"><span class="tray-window">'+picture+'</span><span class="tray-imprint" aria-hidden="true"><i></i>'+number(i+1)+'</span></span>';
    const action=f.href?'<a class="tray-action" draggable="false" href="'+escaped(f.href)+'" aria-label="'+label+'">'+inside+'</a>':'<button class="tray-action" type="button" aria-label="'+label+'">'+inside+'</button>';
    return '<div class="tray-slide">'+action+'</div>';
  }).join('');
  reel.innerHTML=indices.map((i,slot)=>'<button type="button" aria-label="'+escaped(number(i+1)+' · '+frames[i].title)+'"><span class="tray-mini">'+photoImage(frames[i].photo,true,slot===initial+flank,!detail&&slot!==initial+flank)+'</span><small>'+number(i+1)+'</small></button>').join('');
  const slides=Array.from(screen.children) as HTMLElement[], thumbs=Array.from(reel.children) as HTMLButtonElement[];
  let selected=-1,driver:'screen'|'reel'|'control'='control',raf=0;
  const clamp=(i:number)=>Math.max(0,Math.min(indices.length-1,i));
  const pitch=()=>thumbs.length>1?thumbs[1].offsetLeft-thumbs[0].offsetLeft:thumbs[0].offsetWidth;
  const smooth=()=>matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth';
  function prepareCover(slot:number){
    const slide=slides[slot],img=slide.querySelector<HTMLImageElement>('img[data-src]');
    if(!img)return;
    const thumb=thumbs[slot].querySelector('img'),layer=img.parentElement!;
    if(thumb?.currentSrc)layer.style.backgroundImage='url("'+(thumb.currentSrc||thumb.src)+'")';
    img.addEventListener('load',()=>layer.style.removeProperty('background-image'),{once:true});
    img.loading='eager';img.srcset=img.dataset.srcset!;img.src=img.dataset.src!;
    delete img.dataset.src;delete img.dataset.srcset;
  }
  function mark(i:number){
    if(selected===i)return;
    if(selected>=0){thumbs[selected].removeAttribute('aria-current');thumbs[selected].tabIndex=-1;slides[selected].inert=true;}
    selected=i;thumbs[i].tabIndex=0;thumbs[i].setAttribute('aria-current','true');slides[i].inert=false;
    const index=indices[i],f=frames[index];
    if(!detail)for(const step of [0,-1,1])prepareCover(flank+(index+step+countFrames)%countFrames);
    if(f.href){
      const link=document.createElement('a');link.href=f.href;link.textContent=f.title;title.replaceChildren(link);
    }else title.textContent=f.title;
    facts.textContent=f.facts;note.textContent=f.note||'';note.hidden=!f.note;
    count.textContent=number(index+1)+' / '+number(countFrames);
    arrows[0].disabled=i===0;arrows[1].disabled=i===indices.length-1;change(index);
  }
  slides.forEach(slide=>slide.inert=true);
  if(!detail)return mountAlbumWheel(screen,reel,slides,thumbs,arrows,countFrames,flank,initial,mark);
  function align(i:number,behavior:ScrollBehavior){
    screen.scrollTo({left:i*screen.clientWidth,behavior});reel.scrollTo({left:i*pitch(),behavior});
  }
  function go(i:number,behavior:ScrollBehavior=smooth()){
    driver='control';const next=clamp(i);mark(next);align(next,behavior);
  }
  function follow(){
    raf=0;
    if(driver==='screen'){
      const pos=screen.scrollLeft/screen.clientWidth;
      mark(clamp(Math.round(pos)));reel.scrollTo({left:clamp(Math.round(pos))*pitch(),behavior:'instant'});
    }
  }
  for(const [element,source] of [[screen,'screen'],[reel,'reel']] as const){
    for(const event of ['pointerdown','wheel','touchstart'])element.addEventListener(event,()=>driver=source,{passive:true});
    element.onscroll=()=>{
      if(!raf)raf=requestAnimationFrame(follow);
    };
  }
  thumbs.forEach((button,i)=>{button.tabIndex=-1;button.onclick=()=>go(i)});
  let mouseStart:{x:number;left:number}|null=null,dragged=false;
  reel.addEventListener('pointerdown',event=>{
    if(event.pointerType!=='mouse'||event.button!==0)return;
    dragged=false;mouseStart={x:event.clientX,left:reel.scrollLeft};
  });
  reel.addEventListener('pointermove',event=>{
    if(!mouseStart||!event.buttons)return;
    const dx=event.clientX-mouseStart.x;
    if(!dragged&&Math.abs(dx)<5)return;
    dragged=true;reel.setPointerCapture(event.pointerId);reel.style.scrollSnapType='none';
    reel.scrollLeft=mouseStart.left-dx;
  });
  const release=()=>{
    mouseStart=null;
    if(!dragged)return;
    reel.style.removeProperty('scroll-snap-type');
    const nearest=Math.round(reel.scrollLeft/pitch());
    if(detail)reel.scrollTo({left:nearest*pitch(),behavior:smooth()});else go(nearest);
  };
  reel.addEventListener('pointerup',release);reel.addEventListener('pointercancel',release);
  reel.addEventListener('click',event=>{if(dragged){event.stopImmediatePropagation();dragged=false}},true);
  arrows.forEach(button=>button.onclick=()=>go(selected+Number(button.dataset.step)));
  screen.onclick=e=>{if(detail&&(e.target as Element).closest('button'))open(indices[selected])};
  root.onkeydown=e=>{
    if(e.altKey||e.metaKey||e.ctrlKey||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
    e.preventDefault();go(e.key==='Home'?flank:e.key==='End'?flank+countFrames-1:selected+(e.key==='ArrowRight'?1:-1));
    if(reel.contains(document.activeElement))thumbs[selected].focus({preventScroll:true});
  };
  go(flank+initial,'instant');
  if(detail){
    const dialog=byId('photo-viewer'), area=dialog.querySelector<HTMLElement>('.viewer-image-wrap')!;
    let start:Touch|null=null;
    area.addEventListener('touchstart',e=>{start=e.touches.length===1?e.touches[0]:null},{passive:true});
    area.addEventListener('touchcancel',()=>{start=null},{passive:true});
    area.addEventListener('touchend',e=>{
      if(!start)return;
      const dx=e.changedTouches[0].clientX-start.clientX,dy=e.changedTouches[0].clientY-start.clientY;
      start=null;
      if(Math.abs(dx)>42&&Math.abs(dx)>1.4*Math.abs(dy))byId(dx<0?'viewer-next':'viewer-prev').click();
    },{passive:true});
    dialog.addEventListener('close',()=>{
      const index=frames.findIndex(f=>f.photo?.id===dialog.dataset.photoId);
      if(index>=0)go(index,'instant');
    });
  }
  const observer=new ResizeObserver(()=>go(selected,'instant'));observer.observe(screen);observer.observe(reel);
  return ()=>{observer.disconnect();cancelAnimationFrame(raf);root.onkeydown=null};
}

export async function showAlbums(albums:Album[],slug:string,detail:AlbumPage|null,siteName:string){
  const room=document.querySelector<HTMLElement>('.album-room')!;
  const url=new URL(location.href),kind=url.searchParams.get('kind')||'';
  const controls=byId('album-types');
  if(slug&&detail){
    room.dataset.view='photos';controls.hidden=true;
    const back=byId('album-back') as HTMLAnchorElement;
    const indexUrl=new URL('/albums/',location.origin);indexUrl.searchParams.set('album',slug);if(kind)indexUrl.searchParams.set('kind',kind);
    back.href=indexUrl.href;back.hidden=false;
    byId('album-heading').textContent=detail.album.title;document.title=detail.album.title+' · '+siteName;
    const summary=albumFacts({...albums.find(a=>a.id===detail.album.id),...detail.album});
    const desc=byId('album-description');desc.textContent=[summary.year,summary.places,summary.description].filter(Boolean).join(' · ');desc.hidden=!desc.textContent;
    const photos=[...detail.photos];
    while(photos.length<detail.total){
      const next=await api<AlbumPage>('/public/albums/'+encodeURIComponent(slug)+'?limit=120&offset='+photos.length);
      if(!next.photos.length)break;photos.push(...next.photos);
    }
    const frames=photos.map(photo=>({photo,title:photo.title,facts:[photo.geo?.label,photo.captured?.value?.slice(0,10)].filter(Boolean).join(' · '),note:photo.caption}));
    mountTray(frames,0,true,()=>{},index=>document.dispatchEvent(new CustomEvent('photo-atlas:open-photo',{detail:{photos,index,pure:false}})));
    return;
  }
  let dispose=()=>{};
  function draw(filter:string,remembered?:string){
    dispose();
    const list=albums.filter(a=>!filter||a.kind===filter);
    controls.querySelectorAll<HTMLButtonElement>('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.kind===filter)));
    const frames=list.map(album=>{
      const meta=albumFacts(album);
      return {photo:album.cover,title:album.title,facts:[meta.year,meta.places,album.count+' 张作品'].filter(Boolean).join(' · '),note:meta.description,
        href:('/albums/'+encodeURIComponent(album.slug))+(filter?'?kind='+filter:'')};
    });
    if(filter)url.searchParams.set('kind',filter);else url.searchParams.delete('kind');
    url.searchParams.delete('album');
    history.replaceState(history.state,'',url);
    dispose=mountTray(frames,Math.max(0,list.findIndex(a=>a.slug===remembered)),false,i=>{
      history.replaceState({...history.state,selectedAlbum:list[i].slug},'');
    },()=>{});
  }
  draw(['travel','project','series'].includes(kind)?kind:'',url.searchParams.get('album')||history.state?.selectedAlbum);
  controls.querySelectorAll<HTMLButtonElement>('button').forEach(b=>b.onclick=()=>draw(b.dataset.kind||''));
}
