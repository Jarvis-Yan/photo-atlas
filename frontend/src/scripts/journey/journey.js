import {journeyMotion} from './motion.js';
import {journeyMap} from './map.js';
import {photoFacts} from '../photo-flip';
import {label as ui} from './labels.js';

export function setupJourney({imageURL,openPhoto,translatePlace}) {
  const $=id=>document.getElementById(id);
  const toolbar=document.querySelector('.atlas-toolbar'),chips=$('atlas-active-filters');
  const toolbarSlot=document.createComment('original filter controls'),chipsSlot=document.createComment('original selection');
  toolbar.before(toolbarSlot);chips.before(chipsSlot);
  const dialog=$('j-dialog'),range=$('j-range'),arc=document.querySelector('.j-arc');
  const {cover:coverId,poster,coverTitle,coverDate,coverPlace}=document.querySelector('.journey').dataset;
  if (poster && !location.search) {
    const image = $('j-image');
    image.src = poster;
    image.alt = coverTitle;
    image.dataset.id = coverId;
    $('j-date').textContent = coverDate;
    $('j-place').textContent = coverPlace;
    $('j-title').textContent = coverTitle;
  }
  let ordered=[],list=[],index=0,first=true,ready=false;
  const date=p=>p?.captured?.value||'';
  const label=p=>p?.geo?.label||ui('地点待补充');
  const day=p=>date(p).match(/^\d{4}(?:-\d{2}(?:-\d{2})?)?/)?.[0]||'';
  const city=p=>document.documentElement.lang==='zh-CN'?label(p).split(' ').pop().split('·')[0]:translatePlace(label(p));
  const pad=n=>String(n).padStart(2,'0');
  const placeInput=$('atlas-place'),placeField=placeInput.closest('label');
  const placeHome=document.createComment('place selector in records');
  placeField.before(placeHome);
  $('j-place-slot').append(placeField);
  let lastURL=location.href,restorePhoto=history.state?.journeyPhoto||'',restoring=false,resetting=false;
  function changePlace(value){
    if(placeInput.value===value)return;
    placeInput.value=value;placeInput.dispatchEvent(new Event('change',{bubbles:true}));
  }
  const map=journeyMap($('j-legacy-map'),changePlace);
  $('j-overview').onclick=()=>{
    if(placeInput.value)changePlace('');
    else map.overview(list);
  };
  function rememberPhoto(id){
    if(id&&id!==history.state?.journeyPhoto)history.replaceState({...history.state,journeyPhoto:id},'');
  }
  document.addEventListener('change',event=>{
    if(event.target!==placeInput)return;
    const url=new URL(location.href);
    if(restoring||(url.searchParams.get('place')||'')===placeInput.value)return;
    rememberPhoto(current()?.id);
    if(placeInput.value)url.searchParams.set('place',placeInput.value);else url.searchParams.delete('place');
    history.pushState({...history.state,journeyPhoto:null},'',url);
  },true);
  function withoutPlace(href){const url=new URL(href);url.searchParams.delete('place');return url.href}
  window.addEventListener('popstate',()=>{
    if(withoutPlace(lastURL)!==withoutPlace(location.href)){location.reload();return}
    const value=new URL(location.href).searchParams.get('place')||'';
    restorePhoto=history.state?.journeyPhoto||'';
    restoring=true;
    try{if(placeInput.value!==value)changePlace(value);else renderList()}finally{restoring=false}
  });
  function current(){return list[index]}
  const card=document.querySelector('.j-card');
  const front=card.querySelector('.j-card-front'),rear=$('j-card-info'),trigger=$('j-open');
  function showFront() {
    if (card.dataset.flipped !== 'true') return;
    const restoreFocus=rear.contains(document.activeElement);
    card.dataset.flipped='false';
    rear.inert=true;
    front.inert=false;
    trigger.setAttribute('aria-expanded','false');
    if (restoreFocus) trigger.focus({preventScroll:true});
  }
  function showInfo() {
    const p=current();
    if (!p) return;
    const preview=document.querySelector('.j-slide.current img');
    $('j-info-image').src=preview?.currentSrc || preview?.src || imageURL(p,480);
    $('j-info-meta').textContent=[day(p),translatePlace(label(p)),p.geo?.status==='approximate'?ui('地点推测'):''].filter(Boolean).join(' · ');
    $('j-info-title').textContent=p.title;
    $('j-info-caption').textContent=p.caption || '';
    $('j-info-caption').hidden=!p.caption;
    $('j-info-facts').innerHTML=photoFacts(p);
    rear.querySelector('.j-card-scroll').scrollTop=0;
    card.dataset.flipped='true';
    trigger.setAttribute('aria-expanded','true');
    rear.inert=false;
    front.inert=true;
    rear.focus({preventScroll:true});
  }
  trigger.onclick=showInfo;
  $('j-card-return').onclick=showFront;
  $('j-card-view').onclick=()=>{if (list.length) openPhoto(list,index)};
  rear.addEventListener('click',event=>{
    if (!event.target.closest('button') && !window.getSelection()?.toString()) showFront();
  });
  rear.addEventListener('keydown',event=>{
    if (event.key==='Escape' || (event.target===rear && event.key==='Enter')) {
      event.preventDefault();
      showFront();
    }
  });

  const motion=journeyMotion({
    hero:document.querySelector('.j-hero'),rail:arc,range,length:()=>list.length,photoAt:i=>list[i],
    url:(p,w)=>p.id===coverId?poster:imageURL(p,w),
    describe:p=>({short:day(p).slice(5).replace('-','.')||ui('待补'),full:day(p)+' '+translatePlace(label(p))+' '+p.title}),
    select(i){
      showFront();
      const previous=current();index=i;const p=current();
      range.parentElement.querySelector('.j-rail-tip').textContent=(day(p)||ui('日期待补充'))+' · '+translatePlace(label(p));
      $('j-date').textContent=(day(p)||ui('日期待补充')).replaceAll('-',' . ');
      $('j-place').textContent=city(p);$('j-title').textContent=[p.title,p.geo?.status==='approximate'?ui('地点推测'):''].filter(Boolean).join(' · ');
      if(previous?.id!==p.id&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
        for(const node of [city(previous||p)!==city(p)?$('j-place'):null,$('j-title')].filter(Boolean)){
          node.getAnimations().forEach(a=>a.cancel());
          node.animate([{transform:'translateY(3px)'},{transform:'translateY(0)'}],{duration:260,easing:'ease-out'});
        }
      }
      $('j-open').setAttribute('aria-label',ui('查看照片信息')+' · '+p.title);
      range.setAttribute('aria-valuetext',(i+1)+' / '+list.length+' · '+(day(p)||ui('日期待补充'))+' '+translatePlace(label(p))+' '+p.title);
      $('j-current').textContent=pad(i+1);$('j-total').textContent='/ '+list.length;
      $('j-prev').disabled=i===0;$('j-next').disabled=i===list.length-1;
      if(!resetting)map.stop();
    },
    commit(i){if(!resetting)map.focus(list[i]);rememberPhoto(list[i]?.id)}
  });
  function updateTimelineLabels(){
    const labels=document.createDocumentFragment();
    const last=list.length-1;
    const indices=last<0?[]:[...new Set([0,Math.round(last/2),last])];
    const sameMonth=last>=0 && day(list[0]).slice(0,7)===day(list[last]).slice(0,7);
    const seen=new Set();
    for(const index of indices){
      const date=day(list[index]);
      const text=(sameMonth?date:date.slice(0,7)).replaceAll('-','.')||ui('日期待补');
      if(seen.has(text))continue;
      seen.add(text);
      const label=document.createElement('span');
      const percent=last?100*index/last:0;
      label.textContent=text;
      label.style.left=percent+'%';
      label.style.transform='translateX(-'+percent+'%)';
      labels.append(label);
    }
    document.querySelector('.j-scale-labels').replaceChildren(labels);
    $('j-current').style.minWidth=Math.max(2,String(list.length).length)+'ch';
    if(!list.length){
      range.value='0';range.setAttribute('aria-valuetext',ui('没有照片'));
      range.parentElement.style.setProperty('--progress','0%');
    }
  }
  function renderList(){
    if(!ready)return;
    showFront();
    const old=restorePhoto||current()?.id;restorePhoto='';lastURL=location.href;
    list=ordered.slice();
    const cover=list.find(p=>p.id===coverId);
    if(cover){
      const start=list.findIndex(p=>day(p)===day(cover)&&label(p)===label(cover));
      list.splice(list.indexOf(cover),1);list.splice(start,0,cover);
    }
    index=Math.max(0,list.findIndex(p=>p.id===old));
    if(first&&list.length&&!old){const lead=list.findIndex(p=>p.id===coverId);if(lead>=0)index=lead;first=false}
    const count=new Set(list.map(p=>p.geo?.label).filter(Boolean)).size;
    $('j-stats').textContent=count+' '+ui('个地点')+'　/　'+list.length+' '+ui('张作品');
    $('j-filter-count').textContent=$('j-stats').textContent;
    const otherFilters=chips.querySelectorAll('[data-clear]:not([data-clear="place"])').length;
    $('j-filter').dataset.active=String(otherFilters>0);$('j-filter').textContent=otherFilters?ui('筛选')+' · '+otherFilters:ui('筛选');
    $('j-empty').hidden=!!list.length;range.max=Math.max(0,list.length-1);range.disabled=list.length<2;
    document.querySelector('.j-hero').style.visibility=list.length?'':'hidden';
    first=false;
    map.overview(list);updateTimelineLabels();
    resetting=true;
    try{motion.reset(index)}finally{resetting=false}
    if(!list.length){$('j-current').textContent='0';$('j-total').textContent='/ 0';$('j-prev').disabled=$('j-next').disabled=true}
  }
  $('j-filter').onclick=()=>{$('j-fields').append(toolbar,chips);dialog.showModal()};
  $('j-close').onclick=()=>dialog.close();dialog.addEventListener('click',e=>{if(e.target===dialog){const b=dialog.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close()}});
  dialog.onclose=()=>{toolbarSlot.after(toolbar);chipsSlot.after(chips)};
  $('j-reset').onclick=()=>$('atlas-clear').click();
  $('j-records').onclick=()=>{showFront();placeHome.after(placeField);document.body.dataset.journey='off';$('j-back').hidden=false;window.dispatchEvent(new Event('resize'))};
  $('j-back').onclick=()=>{$('j-place-slot').append(placeField);document.body.dataset.journey='on';$('j-back').hidden=true;requestAnimationFrame(()=>$('j-records').focus())};

  $('j-prev').onclick=()=>motion.step(-1);$('j-next').onclick=()=>motion.step(1);

  return {
    show(photos) { ordered=photos; ready=true; renderList(); },
    failed() {
      $('j-stats').textContent=ui('作品读取失败，点击重试');
      $('j-stats').style.pointerEvents='auto';
      $('j-stats').onclick=()=>location.reload();
    }
  };
}
