/** Layout is a presentation layer. The legacy grid and section configuration remain
 *  untouched when switching designs, so old CVs, snapshots and older clients work. */
const sidebarIds = new Set(['profile','iniciatives','methods-tools','languages','references']);
const readingOrder = ['profile','header','about','executive-highlights','experience','education','iniciatives','methods-tools','languages','references'];
const zones = {
    sidebar: {label:'Columna lateral', tone:'dark'},
    main: {label:'Columna principal', tone:'light'},
    top: {label:'Cabecera', tone:'dark'}
};
export const designs = Object.freeze([
    {id:'original',name:'Original',description:'Columna lateral izquierda',areas:['sidebar','main'],diagram:'sidebar main'},
    {id:'right',name:'Lateral derecha',description:'Experiencia primero',areas:['main','sidebar'],diagram:'main sidebar'},
    {id:'header',name:'Cabecera superior',description:'Perfil a todo el ancho',areas:['top','main','sidebar'],diagram:'top top;main sidebar'},
    {id:'single',name:'Una columna',description:'Lectura de arriba abajo',areas:['main'],diagram:'main'}
]);
const byId=id=>designs.find(d=>d.id===id)||designs[0];
const int=(v,lo,hi,fallback)=>Number.isFinite(Number(v))&&v!=null?Math.max(lo,Math.min(hi,Math.round(Number(v)))):fallback;
const infographicLayout=config=>config.layout.visualStyle==='infographic'&&config.layout.atsMode!==true;
const selectedVariant=config=>byId((infographicLayout(config)&&config.layout.infographicVariant)||config.layout.variant);
const originalWidth=config=>int(parseInt(config.layout.columns,10),160,320,200);
export function resolveLayout(config) {
    const variant=selectedVariant(config);
    const settings=(infographicLayout(config)&&config.layout.infographicDesigns?.[variant.id])||config.layout.designs?.[variant.id]||{};
    const width=int(settings.width,160,320,originalWidth(config));
    const topHeight=int(settings.topHeight,115,340,130);
    const legacyAreas=(config.layout.gridAreas||[]).flatMap(row=>String(row).trim().split(/\s+/)).filter(z=>z==='sidebar'||z==='main'||z==='top'||/^[a-z][a-z0-9_-]{0,20}$/.test(z));
    let areaNames=variant.areas, gridAreas, columns, rows;
    if(variant.id==='original'){
        areaNames=[...new Set(legacyAreas)];
        if(!areaNames.length)areaNames=['sidebar','main'];
        gridAreas=(config.layout.gridAreas||[]).filter(row=>typeof row==='string'&&row.trim());
        if(!gridAreas.length)gridAreas=['sidebar main'];
        columns=settings.width!=null&&areaNames.length===2&&areaNames[0]==='sidebar'?width+'px minmax(0,1fr)':config.layout.columns||(areaNames.length===1?'minmax(0,1fr)':'200px minmax(0,1fr)');
        rows=gridAreas.map(()=> 'minmax(0,1fr)').join(' ');
    } else if(variant.id==='right'){
        gridAreas=['main sidebar'];columns='minmax(0,1fr) '+width+'px';rows='minmax(0,1fr)';
    } else if(variant.id==='header'){
        gridAreas=['top top','main sidebar'];columns='minmax(0,1fr) '+width+'px';rows=topHeight+'px minmax(0,1fr)';
    } else {
        gridAreas=['main'];columns='minmax(0,1fr)';rows='minmax(0,1fr)';
    }
    const fallbackArea=areaNames.includes('main')?'main':areaNames[0];
    const placement=section=>{
        if(areaNames.includes(settings.placements?.[section.id]))return settings.placements[section.id];
        if(variant.id==='header'&&['profile','header'].includes(section.id))return 'top';
        if(variant.id==='single')return 'main';
        if(areaNames.includes(section.area))return section.area;
        return sidebarIds.has(section.id)&&areaNames.includes('sidebar')?'sidebar':fallbackArea;
    };
    const defaultOrder=variant.id==='single'?readingOrder:config.sections.map(s=>s.id);
    const order=[...new Set([...(Array.isArray(settings.order)?settings.order:[]),...defaultOrder,...config.sections.map(s=>s.id)])];
    const ordered=[...config.sections].sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id));
    return {variant,settings,width,topHeight,gridAreas,columns,rows,areaNames,
        areas:areaNames.map(id=>({id,...(zones[id]||{label:id,tone:'light'}),...(config.layout.visualStyle==='infographic'&&variant.id==='header'?{tone:'light'}:{})})),
        sections:ordered.map(section=>({section,area:placement(section)}))};
}
function options(config){
    const id=selectedVariant(config).id;
    if(infographicLayout(config)){
        config.layout.infographicDesigns ||= {};
        return config.layout.infographicDesigns[id] ||= JSON.parse(JSON.stringify(config.layout.designs?.[id]||{}));
    }
    config.layout.designs ||= {};
    return config.layout.designs[id] ||= {};
}
export function selectDesign(config,id){
    if(!designs.some(d=>d.id===id))return false;
    if(infographicLayout(config))config.layout.infographicVariant=id;else config.layout.variant=id;return true;
}
export function setDimension(config,key,value){
    if(key!=='width'&&key!=='topHeight')return;
    options(config)[key]=key==='width'?int(value,160,320,200):int(value,115,340,130);
}
export function moveSection(config,id,area){
    const plan=resolveLayout(config);
    if(!plan.areaNames.includes(area)||!config.sections.some(s=>s.id===id))return false;
    const target=options(config);target.placements||={};target.placements[id]=area;
    return true;
}
export function reorderSection(config,id,direction){
    const plan=resolveLayout(config),entry=plan.sections.find(s=>s.section.id===id);
    if(!entry)return false;
    const inZone=plan.sections.filter(e=>e.area===entry.area);
    const other=inZone[inZone.indexOf(entry)+direction];
    if(!other)return false;
    const order=plan.sections.map(e=>e.section.id);
    const a=order.indexOf(id),b=order.indexOf(other.section.id);
    [order[a],order[b]]=[order[b],order[a]];
    options(config).order=order;return true;
}
if(typeof window!=='undefined')window.CVLayouts={designs,resolveLayout,selectDesign,setDimension,moveSection,reorderSection};
