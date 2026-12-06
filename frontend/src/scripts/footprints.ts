import {setupJourney} from './journey/journey.js';
import {label} from './journey/labels.js';
import {clearPreview} from './photo-preview';
import {api,notice,errorText,type Photo} from './api';
import {filterPhotos,photoYear,placeGroups,visitGroups} from './footprints-model';
import 'maplibre-gl/dist/maplibre-gl.css';

const select = document.querySelector<HTMLSelectElement>('#atlas-place')!;
const journey = setupJourney({
  translatePlace: (place:string)=>place,
  openPhoto: (photos:Photo[],index:number) => document.dispatchEvent(new CustomEvent('photo-atlas:open-photo',{detail:{photos,index,pure:true}})),
  imageURL: (photo:Photo,width:number) => clearPreview(photo,width).src
});

async function load() {
  try {
    const data = await api<{photos:Photo[];total:number}>('/public/footprints?limit=500');
    const collected = [...data.photos];
    while (collected.length < data.total) {
      const next = await api<{photos:Photo[]}>(`/public/footprints?limit=500&offset=${collected.length}`);
      if (!next.photos.length) throw new Error('作品数据未加载完整，请重试。');
      collected.push(...next.photos);
    }
    const photos = [...new Map(collected.map(photo => [photo.id,photo])).values()];
    // Older shared URLs can still open their original date range and collection.
    const params = new URLSearchParams(location.search);
    const years = photos.map(photoYear).filter(Boolean);
    const min = years.length ? Math.min(...years) : 0, max = years.length ? Math.max(...years) : 0;
    const from = Math.max(min, Math.min(max, Number(params.get('from')) || min));
    const category = params.get('category') || '';
    const collection = filterPhotos(photos,{
      place:'', category:['人像','自然','城市','星空'].includes(category) ? category : '',
      query:(params.get('q')||'').slice(0,240), includeUndated:params.get('undated') !== '0',
      from, to:Math.max(from, Math.min(max, Number(params.get('to')) || max))
    });
    const places = placeGroups(collection);
    const requested = params.get('place') || '';
    select.replaceChildren(new Option(label('全部地点')+' ('+places.size+')',''));
    if (requested && !places.has(requested)) select.add(new Option(requested,requested));
    for (const [place,items] of places) {
      select.add(new Option(place+' · '+items.length+' '+label('张作品'),place));
    }
    select.value = requested;
    function showPlace() {
      const items = select.value ? places.get(select.value) || [] : collection;
      journey.show([...visitGroups(items).values()].flat());
    }
    select.addEventListener('change',showPlace);
    showPlace();
  } catch (error) {
    journey.failed();
    notice(errorText(error),true);
  }
}
void load();
