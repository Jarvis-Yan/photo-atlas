// A continuous photo position drives both the film and the curved index.
// The native time slider stays absolute; only swiping the film or index coasts.
export function journeyMotion({hero,rail,range,photoAt,length,describe,select,commit,url}){
  const button=hero.querySelector('#j-open'),base=button.querySelector('#j-image');
  const film=document.createElement('div');film.className='j-film';film.setAttribute('aria-hidden','true');
  base.after(film);
  const groove=range.closest('.j-groove');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const slides=new Map(),labels=new Map();
  let chapters=[];
  let position=0,target=0,speed=0,frame=0,stamp=0,active=-1,gesture,skipClick=false,rangePointer=null;
  let springRate=13;
  let generation=0,wheelEnd,upgrade,axis="y";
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
  function layer(i){
    if(slides.has(i))return slides.get(i);
    const p=photoAt(i),node=document.createElement('div'),img=new Image();
    node.className='j-slide';img.alt='';img.draggable=false;img.decoding='async';
    img.onerror=()=>{if(img.dataset.retried)return;img.dataset.retried='1';img.src=url(p,960)};
    node.append(img);film.append(node);slides.set(i,node);img.src=url(p,480);return node;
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
  let photoWidth=0,photoHeight=1,railHeight=0,railWidth=0;
  const card=button.closest('.j-card');
  let overlap=0;
  const radius=getComputedStyle(hero);
  const rx=parseFloat(radius.getPropertyValue('--photo-rx'));
  const ry=parseFloat(radius.getPropertyValue('--photo-ry'));
  const measureCurve=new ResizeObserver(()=>{
    const photo=card.getBoundingClientRect(), dial=rail.getBoundingClientRect();
    photoWidth=photo.width;photoHeight=photo.height||1;railHeight=dial.height;railWidth=dial.width;
    overlap=parseFloat(radius.getPropertyValue('--dial-overlap')) || 0;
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
    const right = y => railWidth + curveX(y) + (overlap || -1);
    const left = y => curveX(y);
    const y = offset => railHeight / 2 + offset;
    const arc = 'A' + photoWidth * rx + ' ' + photoHeight * ry + ' 0 0 ';
    const a = top + radius, b = bottom - radius;
    // WebKit clips the filtered SVG at its viewport. Include the curved ends and stroke.
    band.ownerSVGElement.style.width = Math.ceil(right(top) + 2) + 'px';
    band.setAttribute('d', [
      'M', left(a), y(a), 'Q', left(top), y(top), left(top)+radius, y(top),
      ...(overlap ? ['H', right(top), arc+'0', right(bottom), y(bottom)] : [
        'H', right(top)-radius, 'Q', right(top), y(top), right(a), y(a),
        arc+'0', right(b), y(b), 'Q', right(bottom), y(bottom), right(bottom)-radius, y(bottom)
      ]),
      'H', left(bottom)+radius, 'Q', left(bottom), y(bottom), left(b), y(b),
      arc+'1', left(a), y(a), 'Z'
    ].join(' '));
  }
  function paint(){
    const total=length();if(!total)return;
    const center=Math.round(position),changed=active!==center,chapter=chapterPosition(position),near=Math.floor(chapter);
    for(const [i,node] of slides)if(Math.abs(center-i)>1){node.remove();slides.delete(i)}
    // Neighbours are decoded before the first drag.
    for(let i=Math.max(0,center-1);i<=Math.min(total-1,center+1);i++){
      const node=layer(i),d=i-position;node.classList.toggle('current',i===center);
      const shift=(amount)=>axis==='x'?'translate3d('+amount+'%,0,0)':'translate3d(0,'+amount+'%,0)';
      node.style.transform=shift(100*d);
      node.firstChild.style.transform=shift(-20*d)+' scale('+(1.02+Math.min(1,Math.abs(d))*.13)+')';
    }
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
    range.value=String(center);
    updateRuler();
    if(changed){active=center;select(center)}
  }
  function stop(){dialAnchor=null;cancelAnimationFrame(frame);frame=0;clearTimeout(wheelEnd);clearTimeout(upgrade)}
  function finish(){
    if(!length())return;
    dialAnchor=null;position=limit(Math.round(target));target=position;speed=0;paint();commit(active);
    const i=active,p=photoAt(i),version=++generation;
    upgrade=setTimeout(async()=>{
      const node=slides.get(i);if(!node)return;
      const hd=new Image();hd.alt='';hd.draggable=false;hd.src=url(p,innerWidth<700?960:1600);
      try{await hd.decode()}catch{return}
      if(version!==generation||i!==active||!node.isConnected)return;
      hd.style.transform=node.firstChild.style.transform;node.replaceChildren(hd);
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
  function bind(surface,isRail){
    surface.addEventListener('pointerdown',e=>{
      if(!length()||!e.isPrimary||e.button!==0)return;
      stop();generation++;skipClick=false;
      if(isRail){
        const photo=Math.round(position);
        dialAnchor={chapter:chapters.findLastIndex(i=>i<=photo),photo};
      }
      gesture={id:e.pointerId,x:e.clientX,y:e.clientY,start:position,chapter:chapterPosition(position),last:isRail?chapterPosition(position):position,time:performance.now(),v:0,axis:'',moved:false};
      if(!isRail)surface.setPointerCapture(e.pointerId);
    });
    surface.addEventListener('pointermove',e=>{
      const g=gesture;if(!g||g.id!==e.pointerId)return;
      const dx=e.clientX-g.x,dy=e.clientY-g.y;
      if(!g.moved&&Math.max(Math.abs(dx),Math.abs(dy))<5)return;
      if(!g.moved){g.axis=isRail||Math.abs(dy)>Math.abs(dx)?'y':'x';axis=g.axis;surface.setPointerCapture(e.pointerId);g.moved=true;surface.classList.add('dragging')}
      const distance=g.axis==='x'?dx:dy;
      const pitch=isRail?50:Math.max(115,Math.min(440,(g.axis==='x'?button.clientWidth:button.clientHeight)*.63));
      const now=performance.now(),value=isRail?Math.max(0,Math.min(chapters.length-1,g.chapter-distance/pitch)):limit(g.start-distance/pitch);
      position=isRail?photoPosition(value):value;
      const elapsed=Math.max(7,now-g.time);g.v=.65*g.v+.35*(value-g.last)*1000/elapsed;g.last=value;g.time=now;
      if(reduced.matches)position=Math.round(position);
      paint();
    });
    const release=(e,cancelled=false)=>{
      const g=gesture;if(!g||g.id!==e.pointerId)return;gesture=null;surface.classList.remove('dragging');
      if(!g.moved){dialAnchor=null;if(cancelled)go(Math.round(position));return}
      skipClick=true;const v=cancelled||performance.now()-g.time>115?0:Math.max(-12,Math.min(12,g.v));
      if(isRail)go(photoPosition(Math.round(chapterPosition(position)+v*.12)),0,13,dialAnchor);
      else go(position+v*.14,v);
      setTimeout(()=>{skipClick=false},0);
    };
    surface.addEventListener('pointerup',release);surface.addEventListener('pointercancel',e=>release(e,true));
    surface.addEventListener('click',e=>{
      if(skipClick){e.stopImmediatePropagation();e.preventDefault();return}
      if(isRail&&e.target.closest('[data-index]'))go(Number(e.target.closest('[data-index]').dataset.index));
    },true);
    surface.addEventListener('wheel',e=>{
      if(!length())return;e.preventDefault();stop();generation++;
      const delta=Math.abs(e.deltaY)>Math.abs(e.deltaX)?e.deltaY:e.deltaX;
      position=limit(position+Math.max(-1,Math.min(1,delta*(e.deltaMode?18:1)/165)));paint();
      wheelEnd=setTimeout(()=>go(position),115);
    },{passive:false});
  }
  bind(button,false);bind(rail,true);
  button.addEventListener('pointermove',e=>{
    if(e.pointerType!=='mouse'||gesture||reduced.matches)return;const box=button.getBoundingClientRect();
    button.style.setProperty('--look-x',((e.clientX-box.left)/box.width-.5)*5+'px');
    button.style.setProperty('--look-y',((e.clientY-box.top)/box.height-.5)*4+'px');
  });
  button.addEventListener('pointerleave',()=>{button.style.setProperty('--look-x','0px');button.style.setProperty('--look-y','0px')});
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
    if(range.disabled||!event.isPrimary||event.button!==0||rangePointer!==null)return;
    groove.dataset.pointerFocus='';groove.dataset.scrubbing='';
    event.preventDefault();range.focus({preventScroll:true});
    stop();generation++;axis='y';rangePointer=event.pointerId;
    groove.setPointerCapture(rangePointer);
    rangeBox=groove.getBoundingClientRect();rangeX=event.clientX;paintRange();
  });
  groove.addEventListener('pointermove',event=>{
    if(event.pointerId!==rangePointer)return;
    rangeX=event.clientX;
    if(!frame)frame=requestAnimationFrame(paintRange);
  });
  function releaseRange(event){
    if(event.pointerId!==rangePointer)return;
    cancelAnimationFrame(frame);
    if(event.type==='pointerup')rangeX=event.clientX;
    paintRange();rangePointer=null;delete groove.dataset.scrubbing;go(position,0,22);
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture'])groove.addEventListener(type,releaseRange);
  range.addEventListener('keydown',()=>{delete groove.dataset.pointerFocus});
  range.addEventListener('blur',()=>{delete groove.dataset.pointerFocus});
  range.addEventListener('input',()=>{
    if(rangePointer!==null)return;
    stop();position=target=Number(range.value);finish();
  });
  return {go,step(d){go((frame?target:active)+d)},reset(n){
    stop();generation++;gesture=null;rangePointer=null;delete groove.dataset.scrubbing;active=-1;
    for(const node of slides.values())node.remove();for(const node of labels.values())node.remove();slides.clear();labels.clear();
    chapters=[];
    for(let i=0;i<length();i++)if(!i||photoAt(i).captured?.value?.slice(0,10)!==photoAt(i-1).captured?.value?.slice(0,10))chapters.push(i);
    position=target=limit(n);paint();if(length())finish();
  }};
}
