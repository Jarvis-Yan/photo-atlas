// Map behaviour from the footprints page, driven by the journey's settled photo.
import {label} from './labels.js';
import roads from './liberty-roads.json';
// Named places without photo coordinates may use a broad place viewport only.
// These references never become photo GPS or photo markers. Exact labels include
// the province so homonyms (e.g. Shaxi) are not resolved by substring guessing.
const references = {
    '宁夏 六盘山': { latitude: 35.66, longitude: 106.21, scale: 8, source: 'Getty TGN 1109277', url: 'https://www.getty.edu/vow/TGNFullDisplay?english=N&subjectid=1109277' },
    '内蒙古 库布齐沙漠': { latitude: 40.53, longitude: 107.93, scale: 6, source: 'GeoNames 2036896', url: 'https://www.geonames.org/2036896/' },
    '贵州 黄果树': { latitude: 25.99, longitude: 105.67, scale: 10, source: 'GeoNames 1807486', url: 'https://www.geonames.org/1807486/' },
    '贵州 小七孔': { latitude: 25.25, longitude: 107.71, scale: 9, source: '高德地图 小七孔景区', url: 'https://ditu.amap.com/place/B035600C1Q' },
    '云南 沙溪古镇': { latitude: 26.30, longitude: 99.85, scale: 10, source: 'GeoNames 1280017', url: 'https://www.geonames.org/1280017/shaxi.html' },
};
function placeReference(photo) {
    const geo = photo && photo.geo;
    if (!geo || geo.country && geo.country !== 'CN')
        return null;
    if (Number.isFinite(geo.latitude) && Number.isFinite(geo.longitude) && Math.abs(geo.latitude) <= 90 && Math.abs(geo.longitude) <= 180)
        return null;
    const label = String(geo.label || '').trim().replace(/\s+/g, ' '), reference = references[label];
    return reference ? Object.assign({ label, kind: 'place-area' }, reference) : null;
}
function located(photo) {
    const lat = photo.geo?.latitude, lon = photo.geo?.longitude;
    return typeof lat === 'number' && Number.isFinite(lat) && Math.abs(lat) <= 90 &&
        typeof lon === 'number' && Number.isFinite(lon) && Math.abs(lon) <= 180;
}
function placeGroups(photos) {
    const groups = new Map();
    for (const photo of photos) {
        const label = photo.geo?.label?.trim();
        if (!label)
            continue;
        const group = groups.get(label) || [];
        group.push(photo);
        groups.set(label, group);
    }
    return new Map([...groups.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], 'zh-CN')));
}
function visitKey(photo) { return (/^\d{4}(?:-\d{2}(?:-\d{2})?)?/.exec(photo.captured?.value || '')?.[0] || 'undated') + '~' + encodeURIComponent((photo.geo?.label || '').trim()); }
// A small vector style keeps the same public map data and attribution at every zoom.
function basePalette() {
    const dark = document.documentElement.dataset.theme === 'dark';
    return dark
        ? { land:'#22282a', water:'#192126', boundary:'#555e60', road:'#465052', roadEdge:'#333d42', highway:'#707b7d', text:'#b6c0c1' }
        : { land:'#f1f0eb', water:'#d4dfe2', boundary:'#adb4b1', road:'#d1d2c9', roadEdge:'#c1c4ba', highway:'#b8b3a4', text:'#626e70' };
}
// Geometry filters, line widths and drawing order are from OpenFreeMap Liberty.
function roadColor(id, colors) {
    if (id.endsWith('_casing')) return colors.roadEdge;
    if (id.includes('motorway') || id.includes('trunk_primary')) return colors.highway;
    return colors.road;
}
function journeyBaseStyle() {
    const colors = basePalette();
    const locale = document.documentElement.lang.split('-')[0];
    const nameKeys = locale === 'zh' ? ['name:zh-Hans','name:zh','name'] : ['name:'+locale,'name'];
    const name = ['coalesce', ...nameKeys.map(key => ['get',key])];
    const vector = (id, type, sourceLayer) => ({ id, type, source:'openmaptiles', 'source-layer':sourceLayer });
    function placeNames(id, kind, minzoom, maxzoom, size) {
        return {
            ...vector(id, 'symbol', 'place'), minzoom, maxzoom,
            filter:['==', ['get','class'], kind],
            layout:{ 'text-field':name, 'text-font':['Noto Sans Regular'], 'text-size':size,
                'text-padding':12, 'symbol-sort-key':['coalesce',['get','rank'],99] },
            paint:{ 'text-color':colors.text, 'text-halo-color':colors.land, 'text-halo-width':1.4 }
        };
    }
    return {
        version:8,
        glyphs:'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
        sources:{ openmaptiles:{type:'vector',url:'https://tiles.openfreemap.org/planet'} },
        layers:[
            {id:'paper',type:'background',paint:{'background-color':colors.land}},
            {...vector('water','fill','water'), filter:['!=',['get','brunnel'],'tunnel'],
                paint:{'fill-color':colors.water}},
            {...vector('rivers','line','waterway'), minzoom:7,
                filter:['all',['==',['get','class'],'river'],['!=',['get','brunnel'],'tunnel']],
                paint:{'line-color':colors.water,'line-width':['interpolate',['linear'],['zoom'],7,.7,15,3]}},
            ...roads.map(layer => ({
                ...layer, paint:{...layer.paint, [layer.type+'-color']:roadColor(layer.id, colors)}
            })),
            {...vector('border','line','boundary'),
                filter:['all',['==',['get','admin_level'],2],['!=',['get','maritime'],1],
                    ['!=',['get','disputed'],1],['!', ['has','claimed_by']]],
                paint:{'line-color':colors.boundary,'line-width':.8}},
            {...vector('disputed-border','line','boundary'),
                filter:['all',['!=',['get','maritime'],1],['==',['get','disputed'],1]],
                paint:{'line-color':colors.boundary,'line-width':.8,'line-dasharray':[2,3]}},
            placeNames('countries','country',0,5.5,13),
            placeNames('regions','state',5.5,8,12),
            placeNames('cities','city',7,24,12)
        ]
    };
}
export function journeyMap(container, selectPlace) {
    const status = document.getElementById('j-map-status');
    let engine;
    let shown = [], current, visible = [], map, ready = false, revision = 0;
    const note = document.getElementById('j-map-note');
    const openArea = document.querySelector('.j-map-window');
    function layoutMap() {
        const frame = container.getBoundingClientRect();
        const area = openArea.getBoundingClientRect();
        if (!frame.width || !area.width || !area.height) return;
        const padding = {
            left: Math.max(0, Math.round(area.left - frame.left)),
            top: Math.max(0, Math.round(area.top - frame.top)),
            right: Math.max(0, Math.round(frame.right - area.right)),
            bottom: Math.max(0, Math.round(frame.bottom - area.bottom)),
        };
        for (const [edge, pixels] of Object.entries(padding))
            container.style.setProperty('--map-' + edge, pixels + 'px');
        map?.resize();
        map?.setPadding(padding);
    }
    const motionDuration = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 300;
    function refresh() {
        container.dataset.mode = current ? 'place' : 'overview';
        container.dataset.photo = current?.id || '';
        note.textContent = current && !located(current) ? (placeReference(current) ? label('地图显示地点的大致范围') : label('这张照片暂无公开坐标')) : '';
        note.hidden = !note.textContent;
        if (!ready)
            return;
        revision++;
        map.stop();
        const features = [];
        for (const [label, photos] of placeGroups(visible)) {
            const geo = photos.find(located)?.geo;
            if (!geo)
                continue;
            features.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [geo.longitude, geo.latitude] },
                properties: { label, count: photos.length, selected: label === current?.geo?.label, approximate: photos.some(p => p.geo?.status === 'approximate') } });
        }
        map.getSource('places').setData({ type: 'FeatureCollection', features });
        const duration = motionDuration();
        if (current && located(current)) {
            map.easeTo({ center: [current.geo.longitude, current.geo.latitude], zoom: current.geo.precision === 'city' ? 8 : 10, duration });
            return;
        }
        const area = placeReference(current);
        if (area) {
            map.easeTo({ center: [area.longitude, area.latitude], zoom: area.scale, duration });
            return;
        }
        const bounds = new engine.LngLatBounds();
        for (const photo of shown) {
            const point = located(photo) ? photo.geo : placeReference(photo);
            if (point)
                bounds.extend([point.longitude, point.latitude]);
        }
        if (bounds.isEmpty())
            map.easeTo({ center: [112, 32], zoom: 2.2, duration });
        else
            map.fitBounds(bounds, { padding: Math.min(40, openArea.clientWidth / 8, openArea.clientHeight / 5), maxZoom: 8, duration });
    }
    function paintMap() {
        if (!map || !ready)
            return;
        const dark = document.documentElement.dataset.theme === 'dark';
        const colors = basePalette();
        map.setPaintProperty('paper','background-color',colors.land);
        map.setPaintProperty('water','fill-color',colors.water);
        map.setPaintProperty('rivers','line-color',colors.water);
        for (const layer of roads) {
            map.setPaintProperty(layer.id, layer.type+'-color', roadColor(layer.id, colors));
        }
        for (const id of ['border','disputed-border']) map.setPaintProperty(id,'line-color',colors.boundary);
        for (const id of ['countries','regions','cities']) {
            map.setPaintProperty(id,'text-color',colors.text);
            map.setPaintProperty(id,'text-halo-color',colors.land);
        }
        const accent = dark ? '#8ccff2' : '#286b9a', selected = dark ? '#edf1f7' : '#15243a', text = dark ? '#15243a' : '#ffffff';
        map.setPaintProperty('atlas-clusters', 'circle-color', accent);
        map.setPaintProperty('atlas-cluster-counts', 'text-color', text);
        map.setPaintProperty('atlas-places', 'circle-color', ['case', ['get', 'selected'], selected, ['get', 'approximate'], '#9c723b', accent]);
        map.setPaintProperty('atlas-place-counts', 'text-color', text);
    }
    async function init() {
        try {
            engine = await import('maplibre-gl');
            engine.setWorkerUrl('/maplibre/maplibre-gl-worker.mjs');
            map = new engine.Map({ container, style: journeyBaseStyle(), center: [112, 32], zoom: 2.2, attributionControl: { compact: true } });
            layoutMap();
            map.scrollZoom.disable();
            map.addControl(new engine.NavigationControl({ showCompass: false }), 'top-right');
            let attributionCollapsed = false;
            map.on('sourcedata', () => {
                if (attributionCollapsed || openArea.clientWidth > 650) return;
                const toggle = container.querySelector('.maplibregl-compact-show .maplibregl-ctrl-attrib-button');
                if (toggle) { toggle.click(); attributionCollapsed = true; }
            });
            map.on('error', e => { if (!ready) {
                status.hidden = false;
                status.textContent = label('地图未加载，点击重试');
                status.disabled = false;
            } });
            map.on('load', () => {
                ready = true;
                status.hidden = true;
                map.addSource('places', { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, cluster: true, clusterMaxZoom: 11, clusterRadius: 40, clusterProperties: { photos: ['+', ['get', 'count']] } });
                map.addLayer({ id: 'atlas-clusters', type: 'circle', source: 'places', filter: ['has', 'point_count'], paint: { 'circle-color': '#286b9a', 'circle-radius': ['step', ['get', 'photos'], 20, 20, 25, 60, 31], 'circle-stroke-width': 2, 'circle-stroke-color': '#ffffff' } });
                map.addLayer({ id: 'atlas-cluster-counts', type: 'symbol', source: 'places', filter: ['has', 'point_count'], layout: { 'text-field': ['to-string', ['get', 'photos']], 'text-size': 13, 'text-font': ['Noto Sans Regular'] }, paint: { 'text-color': '#ffffff' } });
                map.addLayer({ id: 'atlas-places', type: 'circle', source: 'places', filter: ['!', ['has', 'point_count']], paint: { 'circle-color': '#286b9a', 'circle-radius': ['step', ['get', 'count'], 16, 10, 20, 30, 25], 'circle-stroke-width': 2, 'circle-stroke-color': '#ffffff' } });
                map.addLayer({ id: 'atlas-place-counts', type: 'symbol', source: 'places', filter: ['!', ['has', 'point_count']], layout: { 'text-field': ['to-string', ['get', 'count']], 'text-size': 12, 'text-font': ['Noto Sans Regular'] }, paint: { 'text-color': '#ffffff' } });
                paintMap();
                refresh();
                map.on('click', async event => {
                    const [feature] = map.queryRenderedFeatures(event.point, { layers: ['atlas-places', 'atlas-clusters'] });
                    if (!feature) return;
                    if (feature.layer.id === 'atlas-places') {
                        selectPlace(feature.properties.label);
                        return;
                    }
                    const atClick = ++revision;
                    try {
                        const zoom = await map.getSource('places').getClusterExpansionZoom(feature.properties.cluster_id);
                        if (atClick === revision)
                            map.easeTo({ center: feature.geometry.coordinates, zoom, duration: motionDuration() ? 400 : 0 });
                    } catch { /* A filter change can retire this cluster before expansion resolves. */ }
                });
                for (const layer of ['atlas-clusters', 'atlas-places']) {
                    map.on('mouseenter', layer, () => map.getCanvas().style.cursor = 'pointer');
                    map.on('mouseleave', layer, () => map.getCanvas().style.cursor = '');
                }
            });
        }
        catch {
            status.disabled = false;
            status.hidden = false;
            status.textContent = label('地图未加载，点击重试');
        }
    }
    status.onclick = () => { map?.remove(); ready = false; status.disabled = true; status.textContent = label('地图加载中…'); init(); };
    new MutationObserver(paintMap).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    const layoutObserver = new ResizeObserver(layoutMap);
    layoutObserver.observe(container);
    layoutObserver.observe(openArea);
    init();
    return {
        overview(photos) { shown = photos; visible = photos; current = undefined; refresh(); },
        focus(photo) { if (!photo || current?.id === photo.id)
            return; current = photo; visible = shown.filter(p => visitKey(p) === visitKey(photo)); refresh(); },
        stop() { map?.stop(); }
    };
}
