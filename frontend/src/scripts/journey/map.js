// Map behaviour from the footprints page, driven by the journey's settled photo.
import {label} from './labels.js';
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
export function journeyMap(container, selectPlace) {
    const status = document.getElementById('j-map-status');
    let engine;
    let shown = [], current, visible = [], map, ready = false, revision = 0;
    const note = document.getElementById('j-map-note');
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
            map.fitBounds(bounds, { padding: Math.min(40, container.clientWidth / 8, container.clientHeight / 5), maxZoom: 8, duration });
    }
    function paintMap() {
        if (!map || !ready)
            return;
        const dark = document.documentElement.dataset.theme === 'dark';
        const ground = dark ? '#192c40' : '#edf2f5', water = dark ? '#122237' : '#cbdce7', ink = dark ? '#b3c2d7' : '#52647a';
        for (const layer of map.getStyle().layers || []) {
            const source = 'source-layer' in layer ? layer['source-layer'] : '';
            if (layer.id.startsWith('atlas-'))
                continue;
            if (layer.type === 'background')
                map.setPaintProperty(layer.id, 'background-color', ground);
            if (layer.type === 'fill') {
                if (source === 'water')
                    map.setPaintProperty(layer.id, 'fill-color', water);
                else if (['landcover', 'landuse', 'park', 'building'].includes(source || ''))
                    map.setPaintProperty(layer.id, 'fill-color', dark ? '#23394b' : '#dde6e8');
            }
            if (layer.type === 'line' && source === 'transportation')
                map.setPaintProperty(layer.id, 'line-color', dark ? '#344c60' : '#f8fafb');
            if (layer.type === 'symbol' && layer.layout?.['text-field']) {
                map.setPaintProperty(layer.id, 'text-color', ink);
                map.setPaintProperty(layer.id, 'text-halo-color', ground);
            }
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
            map = new engine.Map({ container, style: 'https://tiles.openfreemap.org/styles/liberty', center: [112, 32], zoom: 2.2, attributionControl: { compact: true } });
            map.scrollZoom.disable();
            map.addControl(new engine.NavigationControl({ showCompass: false }), 'top-right');
            let attributionCollapsed = false;
            map.on('sourcedata', () => {
                if (attributionCollapsed || container.clientWidth > 650) return;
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
    new ResizeObserver(() => { if (container.clientWidth && container.clientHeight)
        map?.resize(); }).observe(container);
    init();
    return {
        overview(photos) { shown = photos; visible = photos; current = undefined; refresh(); },
        focus(photo) { if (!photo || current?.id === photo.id)
            return; current = photo; visible = shown.filter(p => visitKey(p) === visitKey(photo)); refresh(); },
        stop() { map?.stop(); }
    };
}
