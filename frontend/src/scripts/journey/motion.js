// Red and green encode horizontal and vertical source sampling offsets.
function updateGlass(print,width,height,rx,ry){
  const card=print.closest('.j-card');
  const texture=document.createElement('canvas');
  texture.width=192;
  texture.height=384;
  const ctx=texture.getContext('2d');
  if(!ctx)return;
  const pixels=ctx.createImageData(texture.width,texture.height);
  const light=ctx.createImageData(texture.width,texture.height);
  print.toggleAttribute('data-refract',true);
  const sourceWidth=print.clientWidth, sourceHeight=print.clientHeight;
  const depth=Math.min(84,width*.10,height*.15);
  const scale=Math.max(depth*.85,width*.08,height*.06);
  // Beyond each tangent line, the print follows a cylinder turning away from the camera.
  const maxAngle=68*Math.PI/180;
  const farDepth=.06; // depth / camera distance at the silhouette
  const curvature=farDepth/(1-Math.cos(maxAngle));
  function arcAngle(chordRatio){
    return Math.asin(chordRatio*(1+curvature)/Math.hypot(1,chordRatio*curvature))-Math.atan(chordRatio*curvature);
  }
  const neckRadius=depth*(1+farDepth)/Math.sin(maxAngle);
  for(let row=0;row<texture.height;row++){
    const y=((row+.5)/texture.height-.5)*sourceHeight/height+.5;
    const v=(y-.5)/ry, cos=Math.sqrt(1-v*v);
    const edge=width*rx*(1-cos);
    const slope=width*rx*v/(height*ry*cos);
    const normal=Math.hypot(1,slope);
    const direction=y<.5 ? -1 : 1;
    const turn=y<.5 ? .04 : .052;
    const t=Math.min(y,1-y)/turn;
    const span=height*turn;
    const radius=span*(1+farDepth)/Math.sin(maxAngle);
    const chord=span*Math.min(1,Math.max(0,1-t));
    // Invert the projected chord to recover the texture coordinate along the arc.
    const q=chord/radius;
    const angle=arcAngle(q);
    const recession=curvature*(1-Math.cos(angle));
    const verticalOffset=direction*(radius*angle-chord);
    for(let col=0;col<texture.width;col++){
      const x=((col+.5)/texture.width-.5)*sourceWidth+width/2;
      const distance=Math.max(0,(x-edge)/normal);
      const neckChord=Math.max(0,depth-distance);
      const neckAngle=arcAngle(neckChord/neckRadius);
      const neckBend=1-Math.cos(neckAngle);
      const shoulder=neckBend/(1-Math.cos(maxAngle));
      const offset=(row*texture.width+col)*4;
      // Sample outward along the neck normal as the surface turns behind the cap.
      const shoulderOffset=(neckChord-neckRadius*neckAngle)/normal;
      const dx=shoulderOffset+(x-width*.55)*recession*(1-shoulder);
      const dy=-shoulderOffset*slope+(y-.5)*height*curvature*neckBend+verticalOffset*(1-shoulder);
      pixels.data[offset]=128+255*dx/scale;
      pixels.data[offset+1]=128+255*dy/scale;
      pixels.data[offset+3]=255;

      // The narrow highlight tapers away from the shoulder like light on cut glass.
      const reach=Math.exp(-distance/(width*.58));
      const highlight=(t-.91-.08*reach)/(.19+.07*reach);
      const shadow=(t-.32)/.32;
      const gloss=(.12+.20*reach)*Math.exp(-highlight*highlight);
      const shade=.13*Math.exp(-shadow*shadow)+.22*(1-Math.cos(angle));
      const reflection=(gloss-shade)*(1-shoulder)*(y<.5?1:.66)-.18*neckBend;
      const tone=reflection>0 ? 251 : 32;
      light.data[offset]=light.data[offset+1]=light.data[offset+2]=tone;
      light.data[offset+3]=255*Math.abs(reflection);
    }
  }
  ctx.putImageData(pixels,0,0);
  const normals=document.getElementById('j-glass-normals');
  normals.setAttribute('width',String(sourceWidth));
  normals.setAttribute('height',String(sourceHeight));
  normals.setAttribute('href',texture.toDataURL());
  ctx.putImageData(light,0,0);
  card.style.setProperty('--glass-reflection','url('+texture.toDataURL()+')');
  document.getElementById('j-glass-bend').setAttribute('scale',String(scale));
}

// A continuous photo position drives both the film and the curved index.
// The native time slider stays absolute; only swiping the film or index coasts.
export function journeyMotion({hero,rail,range,photoAt,length,describe,select,commit,url}){
  const button=hero.querySelector('#j-open'),base=button.querySelector('#j-image');
  // Each photograph covers 120 degrees of the drum. Adjacent facets share endpoints.
  const facets=18, halfArc=Math.PI/3;
  const film=document.createElement('div');film.className='j-film';film.setAttribute('aria-hidden','true');
  base.after(film);
  const groove=range.closest('.j-groove');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const slides=new Map(),labels=new Map();
  let chapters=[];
  let position=0,target=0,speed=0,frame=0,stamp=0,active=-1,gesture,skipClick=false,rangePointer=null;
  let springRate=13;
  let generation=0,wheelEnd,upgrade;
  const limit=x=>Math.min(Math.max(0,x),Math.max(0,length()-1));
  const tickRow=groove.querySelector('.j-ticks');
  let tickIntervals=0;
  function updateRuler(){
    const fraction=length()>1?position/(length()-1):0;
    groove.style.setProperty('--progress',fraction*100+'%');
    groove.style.setProperty('--tip-offset',-fraction*100+'%');
    tickRow.style.setProperty('--lens-index',String(fraction*tickIntervals));
  }
  new ResizeObserver(([entry])=>{
    const intervals=Math.max(1,Math.round(entry.contentRect.width/9));
    if(intervals===tickIntervals)return;
    tickIntervals=intervals;
    const ticks=document.createDocumentFragment();
    for(let i=0;i<=intervals;i++){
      const mark=document.createElement('i');
      mark.style.setProperty('--at',String(i));ticks.append(mark);
    }
    tickRow.replaceChildren(ticks);updateRuler();
  }).observe(groove);
  function setPrint(node,img){
    if(!img.naturalWidth||!node.isConnected)return;
    node.style.setProperty('--print-source','url('+JSON.stringify(img.currentSrc||img.src)+')');
    node.dataset.ready='';
    if(node.classList.contains('current'))rememberPrint(node);
  }
  function rememberPrint(node){
    film.style.setProperty('--print-source',node.style.getPropertyValue('--print-source'));
    film.parentElement.dataset.ready='';
  }
  function layer(i){
    if(slides.has(i))return slides.get(i);
    const p=photoAt(i),node=document.createElement('div'),img=new Image();
    node.className='j-slide';img.alt='';img.draggable=false;img.decoding='async';
    img.onerror=()=>{if(img.dataset.retried)return;img.dataset.retried='1';img.src=url(p,960)};
    node.append(img);
    for(let k=0;k<facets;k++){
      const facet=document.createElement('span'),print=document.createElement('i');
      facet.className='j-facet';
      print.style.top='calc(1px - '+k+' * var(--facet-height))';
      print.style.height='calc('+facets+' * var(--facet-height))';
      facet.append(print);node.append(facet);
    }
    img.onload=()=>setPrint(node,img);
    film.append(node);slides.set(i,node);img.src=url(p,480);return node;
  }
  let dialAnchor=null;
  function chapterPhoto(c){
    return dialAnchor?.chapter===c ? dialAnchor.photo : chapters[c];
  }
  function chapterPosition(x){
    const c=Math.max(0,chapters.findLastIndex((_,i)=>chapterPhoto(i)<=x));
    const next=chapterPhoto(c+1);
    if(next===undefined)return c;
    // A photo swipe turns the dial only when it crosses into the next date.
    const start=dialAnchor ? chapterPhoto(c) : next-1;
    return c+Math.max(0,(x-start)/(next-start));
  }
  function photoPosition(c){
    c=Math.max(0,Math.min(chapters.length-1,c));const i=Math.floor(c);
    const start=chapterPhoto(i);
    return start+(c-i)*((chapterPhoto(i+1)??start)-start);
  }
  const band = rail.querySelector('.j-drum');
  const grooves = rail.querySelector('.j-drum-grooves');
  let drawnChapter=NaN;
  let photoWidth=0,photoHeight=1,railHeight=0,railWidth=0;
  const card=button.closest('.j-card');
  const radius=getComputedStyle(hero);
  const rx=parseFloat(radius.getPropertyValue('--photo-rx'));
  const ry=parseFloat(radius.getPropertyValue('--photo-ry'));
  let drumRadius=0,facetHeight=1;
  const measureCurve=new ResizeObserver(()=>{
    const photo=card.getBoundingClientRect(), dial=rail.getBoundingClientRect();
    if(photo.width && photo.height && (photo.width!==photoWidth || photo.height!==photoHeight)){
      updateGlass(base.parentElement,photo.width,photo.height,rx,ry);
      drumRadius=base.parentElement.clientHeight/(2*Math.sin(halfArc));
      facetHeight=2*drumRadius*Math.sin(halfArc/facets);
      film.style.setProperty('--facet-height',facetHeight+'px');
    }
    drawnChapter=NaN;
    photoWidth=photo.width;photoHeight=photo.height||1;railHeight=dial.height;railWidth=dial.width;
    if (photoWidth && railWidth && railHeight) drawBand();
    if(length()&&active>=0)paint();
  });
  measureCurve.observe(card);measureCurve.observe(rail);
  // Both sides of the date band follow the same ellipse as the edge of the photo.
  function curveX(y) {
    const fraction = y / (photoHeight * ry);
    return photoWidth * rx * (1 - Math.sqrt(Math.max(0, 1 - fraction * fraction)));
  }
  function dateOffset(distance) {
    return railHeight * .46 * Math.sin(distance * .43);
  }
  function drawBand() {
    const bottom = railHeight / 2 - 1;
    const top = -bottom;
    const radius = 7;
    const right = y => railWidth + curveX(y) + 1;
    const left = y => curveX(y);
    const y = offset => railHeight / 2 + offset;
    const arc = 'A' + photoWidth * rx + ' ' + photoHeight * ry + ' 0 0 ';
    const a = top + radius, b = bottom - radius;
    // Round the cap's two inside corners into the shoulder, tangent to its ellipse.
    const rise=Math.min(railWidth*.26,(photoHeight-railHeight)*.4);
    const inset=railWidth*.21;
    const neckTop=top-rise, neckBottom=bottom+rise;
    const svg=band.ownerSVGElement;
    const width=Math.ceil(right(neckTop)+2), height=railHeight+2*rise;
    svg.setAttribute('viewBox',[0,-rise,width,height].join(' '));
    svg.style.width=width+'px';
    svg.style.height=height+'px';
    svg.style.top=-rise+'px';
    band.setAttribute('d', [
      'M', left(a), y(a), 'Q', left(top), y(top), left(top)+radius, y(top),
      'H',right(top)-inset,'Q',right(top),y(top),right(neckTop),y(neckTop),
      arc+'0',right(neckBottom),y(neckBottom),
      'Q',right(bottom),y(bottom),right(bottom)-inset,y(bottom),
      'H', left(bottom)+radius, 'Q', left(bottom), y(bottom), left(b), y(b),
      arc+'1', left(a), y(a), 'Z'
    ].join(' '));
    rail.querySelector('.j-cap-lip').setAttribute('d',[
      'M',right(neckTop)-2,y(neckTop),arc+'0',right(neckBottom)-2,y(neckBottom)
    ].join(' '));
  }
  // Project both ends of each strip. Clamping the hidden arc keeps the projection
  // monotonic when a photo passes the silhouette, including on flattened WebKit layers.
  function project(angle){
    return drumRadius*(Math.sin(halfArc)+Math.sin(Math.max(-Math.PI/2,Math.min(Math.PI/2,angle))));
  }
  function projectPhoto(node,distance){
    const start=(2*distance-1)*halfArc;
    let top=project(start);
    for(let k=0;k<facets;k++){
      const bottom=project(start+2*halfArc*(k+1)/facets);
      const scale=(bottom-top)/facetHeight;
      // Bleed one source pixel across each joint to cover subpixel raster rounding.
      node.children[k+1].style.transform='translate3d(0,'+(top-scale)+'px,0) scaleY('+scale+')';
      top=bottom;
    }
  }
  let turn=0,turnFrame=0;
  function renderFilm(){
    for(const [i,node] of slides){
      const d=i-position-turn;
      // Once the info panel starts opening only the active photo rolls away.
      const visible=Math.abs(d)<1 && (!turn||i===active);
      node.style.visibility=visible?'visible':'hidden';
      if(visible)projectPhoto(node,d);
    }
  }
  const caption=hero.querySelector('.j-photo-caption');
  const info=hero.querySelector('.j-card-rear');
  function renderTurn(progress){
    turn=progress;
    const value=String(turn);
    caption.style.setProperty('--photo-turn',value);
    info.style.setProperty('--photo-turn',value);
    renderFilm();
  }
  function flip(back){
    cancelAnimationFrame(turnFrame);
    const end=back?1:0,from=turn;
    if(reduced.matches||from===end){renderTurn(end);return}
    const start=performance.now(),duration=520*Math.abs(end-from);
    function advance(now){
      const t=Math.max(0,Math.min(1,(now-start)/duration));
      renderTurn(t===1?end:from+(end-from)*t*t*(3-2*t));
      if(t<1)turnFrame=requestAnimationFrame(advance);
    }
    turnFrame=requestAnimationFrame(advance);
  }
  function paint(){
    const total=length();if(!total)return;
    const center=Math.round(position),changed=active!==center,chapter=chapterPosition(position),near=Math.floor(chapter);
    for(const [i,node] of slides)if(Math.abs(center-i)>1){node.remove();slides.delete(i)}
    // Neighbours are decoded before the first drag.
    for(let i=Math.max(0,center-1);i<=Math.min(total-1,center+1);i++){
      layer(i).classList.toggle('current',i===center);
    }
    const current=slides.get(center);
    if(changed && current.hasAttribute('data-ready'))rememberPrint(current);
    renderFilm();
    if(chapter!==drawnChapter){
      drawnChapter=chapter;drawDial(chapter,near);
    }
    if(changed){range.value=String(center);active=center;select(center)}
    updateRuler();
  }
  function drawDial(chapter,near){
    // The engraved separators travel with the dates around the stationary drum.
    const seams = [];
    for (let slot = -3; slot <= 3; slot++) {
      const distance = near + slot + .5 - chapter;
      if (Math.abs(distance) > 3.35) continue;
      const offset = dateOffset(distance), edge = curveX(offset);
      seams.push('M', edge + 3, railHeight / 2 + offset, 'h', railWidth - 7);
    }
    grooves.setAttribute('d', seams.join(' '));
    const keep=new Set();
    for(let i=Math.max(0,near-3);i<=Math.min(chapters.length-1,near+4);i++){
      keep.add(i);let label=labels.get(i);
      if(!label){
        label=document.createElement('button');label.type='button';label.dataset.index=chapters[i];
        const text=describe(photoAt(chapters[i]));label.textContent=text.short;label.setAttribute('aria-label',text.full);rail.append(label);labels.set(i,label);
      }
      const d=i-chapter, offset=dateOffset(Math.max(-3.35, Math.min(3.35, d)));
      const edge=curveX(offset);
      label.style.top=(railHeight/2+offset)+'px';
      label.style.left='calc(50% + '+edge+'px)';
      const heightScale=Math.max(.38, Math.cos(d * .43));
      label.style.transform='translate(-50%,-50%) scale('+(1-.05*Math.min(3,Math.abs(d)))+','+heightScale+')';
      const opacity = Math.min(1, Math.max(0, 3.35 - Math.abs(d)));
      label.style.opacity=String(opacity);
      label.style.visibility=opacity ? 'visible' : 'hidden';
      label.setAttribute('aria-current',String(i===Math.round(chapter)));label.tabIndex=i===Math.round(chapter)?0:-1;
    }
    for(const [i,node] of labels)if(!keep.has(i)){labels.delete(i);node.remove()}
  }
  let pendingPaint=0;
  function schedulePaint(){
    if(!pendingPaint)pendingPaint=requestAnimationFrame(()=>{pendingPaint=0;paint()});
  }
  function stop(){cancelAnimationFrame(pendingPaint);pendingPaint=0;dialAnchor=null;cancelAnimationFrame(frame);frame=0;clearTimeout(wheelEnd);clearTimeout(upgrade)}
  function finish(){
    if(!length())return;
    dialAnchor=null;position=limit(Math.round(target));target=position;speed=0;paint();commit(active);
    const i=active,p=photoAt(i),version=++generation;
    upgrade=setTimeout(async()=>{
      const node=slides.get(i);if(!node)return;
      const hd=new Image();hd.alt='';hd.draggable=false;hd.src=url(p,innerWidth<700?960:1600);
      try{await hd.decode()}catch{return}
      if(version!==generation||i!==active||!node.isConnected)return;
      node.firstChild.replaceWith(hd);setPrint(node,hd);
      base.src=hd.src;base.dataset.id=p.id;base.alt=p.alt||p.title;
    },100);
  }
  function tick(now){
    const dt=Math.min(.032,Math.max(.001,(now-stamp)/1000));stamp=now;
    // Analytic critically damped spring. A new gesture interrupts the current frame.
    const d=position-target,omega=springRate,term=speed+omega*d,decay=Math.exp(-omega*dt);
    position=limit(target+(d+term*dt)*decay);speed=(speed-omega*term*dt)*decay;
    paint();
    if(Math.abs(position-target)<.003&&Math.abs(speed)<.04){frame=0;finish()}
    else frame=requestAnimationFrame(tick);
  }
  function go(n,velocity=0,rate=13,anchor=null){
    stop();dialAnchor=anchor;if(!length())return;
    springRate=rate;target=limit(Math.round(n));speed=velocity;
    if(reduced.matches||Math.abs(position-target)<.003){finish();return}
    stamp=performance.now();frame=requestAnimationFrame(tick);
  }
  function settlePhoto(velocity){
    if(reduced.matches||Math.abs(velocity)<1.35){
      go(position,0,20);
      return;
    }
    stop();
    const from=position;
    const projected=velocity*.27;
    let landing=Math.round(from+projected);
    // A deliberate flick near a frame boundary should continue in its direction.
    if((landing-from)/projected<.45)landing+=Math.sign(velocity);
    target=limit(landing);
    if(target===from){finish();return}
    // A cubic ease-out starts at the measured velocity and reaches zero exactly
    // at the chosen photo. Clamping the destination also shortens boundary stops.
    const duration=3000*(target-from)/velocity;
    const start=performance.now();
    function coast(now){
      const t=Math.max(0,Math.min(1,(now-start)/duration));
      if(t===1){frame=0;finish();return}
      position=target+(from-target)*(1-t)**3;
      paint();
      frame=requestAnimationFrame(coast);
    }
    frame=requestAnimationFrame(coast);
  }
  function dropCapture(surface,id){
    if(surface.hasPointerCapture(id))surface.releasePointerCapture(id);
  }
  function releaseGesture(cancelled){
    const g=gesture;
    gesture=null;
    g.surface.classList.remove('dragging');
    dropCapture(g.surface,g.id);
    if(!g.moved){
      dialAnchor=null;
      if(cancelled||g.braking)skipClick=true;
      if(position!==Math.round(position))go(position,0,20);
      return;
    }
    skipClick=true;
    const idle=Math.max(0,performance.now()-g.time);
    const v=cancelled?0:Math.max(-12,Math.min(12,g.v));
    if(g.surface===rail){
      const carry=idle>115?0:v*.12;
      go(photoPosition(Math.round(chapterPosition(position)+carry)),0,13,dialAnchor);
    }else{
      settlePhoto(v*Math.exp(-Math.max(0,idle-16)/35));
    }
  }
  function bind(surface,isRail){
    surface.addEventListener('pointerdown',e=>{
      if(!length()||!e.isPrimary||e.button!==0||rangePointer!==null)return;
      if(gesture)releaseGesture(true);
      const braking=!isRail && frame!==0 && target!==position;
      stop();generation++;skipClick=false;
      if(isRail){
        const photo=Math.round(position);
        dialAnchor={chapter:chapters.findLastIndex(i=>i<=photo),photo};
      }
      gesture={surface,braking,id:e.pointerId,x:e.clientX,y:e.clientY,start:position,chapter:chapterPosition(position),last:isRail?chapterPosition(position):position,time:performance.now(),v:0,axis:'',moved:false};
      if(!isRail)surface.setPointerCapture(e.pointerId);
    });
    surface.addEventListener('pointermove',e=>{
      const g=gesture;if(!g||g.surface!==surface||g.id!==e.pointerId)return;
      const dx=e.clientX-g.x,dy=e.clientY-g.y;
      if(!g.moved&&Math.max(Math.abs(dx),Math.abs(dy))<5)return;
      if(!g.moved){
        g.axis=isRail||Math.abs(dy)>Math.abs(dx)?'y':'x';
        // At the centre of the cylinder, screen travel equals arc length.
        g.pitch=isRail?50:g.axis==='y'?2*halfArc*drumRadius:photoWidth*halfArc/Math.sin(halfArc);
        surface.setPointerCapture(e.pointerId);g.moved=true;surface.classList.add('dragging');
      }
      const distance=g.axis==='x'?dx:dy;
      const now=performance.now(),offset=distance/Math.max(1,g.pitch);
      const value=isRail?Math.max(0,Math.min(chapters.length-1,g.chapter-offset)):limit(g.start-offset);
      position=isRail?photoPosition(value):value;
      const elapsed=Math.max(1,now-g.time);
      const measured=(value-g.last)*1000/elapsed;
      if(isRail)g.v=.65*g.v+.35*(value-g.last)*1000/Math.max(7,elapsed);
      else{
        if(measured*g.v<0)g.v=0;
        g.v+=(measured-g.v)*(-Math.expm1(-elapsed/38));
      }
      g.last=value;g.time=now;
      if(reduced.matches)position=Math.round(position);
      schedulePaint();
    });
    surface.addEventListener('click',e=>{
      if(skipClick&&e.detail!==0){e.stopImmediatePropagation();e.preventDefault();return}
      if(isRail&&e.target.closest('[data-index]'))go(Number(e.target.closest('[data-index]').dataset.index));
    },true);
    surface.addEventListener('wheel',e=>{
      if(!length())return;e.preventDefault();if(!pendingPaint)stop();clearTimeout(wheelEnd);generation++;
      const delta=Math.abs(e.deltaY)>Math.abs(e.deltaX)?e.deltaY:e.deltaX;
      position=limit(position+Math.max(-1,Math.min(1,delta*(e.deltaMode?18:1)/165)));schedulePaint();
      wheelEnd=setTimeout(()=>go(position),115);
    },{passive:false});
  }
  bind(button,false);bind(rail,true);
  for(const surface of [button,rail])surface.addEventListener('keydown',e=>{
    if(['ArrowRight','ArrowDown','ArrowLeft','ArrowUp'].includes(e.key)){e.preventDefault();go(active+(['ArrowRight','ArrowDown'].includes(e.key)?1:-1))}
  });
  let rangeBox,rangeX;
  function paintRange(){
    frame=0;
    const raw=limit((rangeX-rangeBox.left)/rangeBox.width*(length()-1));
    const next=reduced.matches?Math.round(raw):raw;
    if(position===next)return;
    position=target=next;paint();
  }
  groove.addEventListener('pointerdown',event=>{
    if(range.disabled||!event.isPrimary||event.button!==0||gesture)return;
    if(rangePointer!==null)releaseRange();
    groove.dataset.pointerFocus='';groove.dataset.scrubbing='';
    event.preventDefault();range.focus({preventScroll:true});
    stop();generation++;rangePointer=event.pointerId;
    groove.setPointerCapture(rangePointer);
    rangeBox=groove.getBoundingClientRect();rangeX=event.clientX;paintRange();
  });
  groove.addEventListener('pointermove',event=>{
    if(event.pointerId!==rangePointer)return;
    rangeX=event.clientX;
    if(!frame)frame=requestAnimationFrame(paintRange);
  });
  function releaseRange(finalX){
    const id=rangePointer;
    rangePointer=null;
    dropCapture(groove,id);
    cancelAnimationFrame(frame);
    if(finalX!==undefined)rangeX=finalX;
    paintRange();delete groove.dataset.scrubbing;go(position,0,22);
  }
  function endPointer(event){
    const cancelled=event.type!=='pointerup';
    if(gesture?.id===event.pointerId)releaseGesture(cancelled);
    if(rangePointer===event.pointerId)releaseRange(cancelled?undefined:event.clientX);
  }
  // Capture phase also sees a release over another control. A window may never
  // receive the release outside the app, so reconcile button state on re-entry.
  for(const type of ['pointerup','pointercancel'])window.addEventListener(type,endPointer,true);
  for(const type of ['pointerover','pointermove']){
    window.addEventListener(type,event=>{
      if(event.pointerType==='mouse' && !(event.buttons&1))endPointer(event);
    },true);
  }
  for(const surface of [button,rail,groove]){
    surface.addEventListener('lostpointercapture',event=>{
      if(event.target===surface)endPointer(event);
    });
  }
  function cancelDrag(){
    if(gesture)releaseGesture(true);
    if(rangePointer!==null)releaseRange();
  }
  window.addEventListener('blur',cancelDrag);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelDrag()});
  range.addEventListener('keydown',()=>{delete groove.dataset.pointerFocus});
  range.addEventListener('blur',()=>{delete groove.dataset.pointerFocus});
  range.addEventListener('input',()=>{
    if(rangePointer!==null)return;
    stop();position=target=Number(range.value);finish();
  });
  return {go,flip,step(d){go((frame?target:active)+d)},reset(n){
    if(gesture){gesture.surface.classList.remove('dragging');dropCapture(gesture.surface,gesture.id);gesture=null}
    if(rangePointer!==null){dropCapture(groove,rangePointer);rangePointer=null}
    stop();generation++;delete groove.dataset.scrubbing;active=-1;drawnChapter=NaN;delete film.parentElement.dataset.ready;film.style.removeProperty('--print-source');
    for(const node of slides.values())node.remove();for(const node of labels.values())node.remove();slides.clear();labels.clear();
    chapters=[];
    for(let i=0;i<length();i++)if(!i||photoAt(i).captured?.value?.slice(0,10)!==photoAt(i-1).captured?.value?.slice(0,10))chapters.push(i);
    position=target=limit(n);paint();if(length())finish();
  }};
}
