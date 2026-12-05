import {api, escaped, type Photo} from './api';
import {flipMarkup, installPhotoFlip, preparePhotoFlip} from './photo-flip';
import {installGlassButtons} from './glass-button';

export function wallCard(slot:HTMLElement) {
  installPhotoFlip(slot);
  installGlassButtons(slot);
  let photo:Photo|undefined;
  let request:AbortController|undefined;
  let front:HTMLImageElement|null=null;
  let detailUrl='';

  function clear() {
    request?.abort();
    slot.hidden=true;
    slot.replaceChildren();
    front=null;
    photo=undefined;
  }
  function select(link:HTMLAnchorElement,image:HTMLImageElement) {
    clear();
    detailUrl=link.href;
    const title=link.textContent?.trim() || '';
    const markup=(data:Parameters<typeof flipMarkup>[0])=>
      flipMarkup(data,0,'<img alt="" draggable="false" src="'+escaped(image.src)+'"/>');
    slot.innerHTML=markup({title,caption:'',tags:[]});
    front=slot.querySelector('.flip-front img');
    preparePhotoFlip(slot);
    const pending=new AbortController();
    request=pending;
    api<Photo>('/public/photos/'+encodeURIComponent(link.dataset.slug!),{signal:pending.signal}).then(data=>{
      if(pending.signal.aborted)return;
      photo=data;
      // Update the copy in place even if the visitor is already turning the card.
      const template=document.createElement('template');
      template.innerHTML=markup(data);
      slot.querySelector('.flip-copy')!.replaceChildren(...template.content.querySelector('.flip-copy')!.childNodes);
      const save=template.content.querySelector('.flip-save');
      if(save)slot.querySelector('.flip-actions')!.append(save);
      slot.dispatchEvent(new Event('photo-atlas:layout'));
    }).catch(()=>{/* The local print, title and detail link also work offline. */});
  }
  slot.addEventListener('click',event=>{
    if(!(event.target as Element).closest('[data-photo-index]'))return;
    if(photo)document.dispatchEvent(new CustomEvent('photo-atlas:open-photo',{detail:{photos:[photo],index:0,pure:true}}));
    else location.assign(detailUrl);
  });
  function place(x:number,y:number,w:number,h:number,image:HTMLImageElement) {
    if(!front)return;
    if(front.src!==image.src)front.src=image.src;
    Object.assign(slot.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});
    slot.hidden=false;
  }
  return {clear,select,place};
}
