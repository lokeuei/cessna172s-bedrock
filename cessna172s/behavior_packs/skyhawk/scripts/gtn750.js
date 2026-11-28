import {system,world} from '@minecraft/server';
import {ActionFormData,ModalFormData} from '@minecraft/server-ui';
import {TerrainLoader} from './terrain-loader.js';
import {resetAircraft,getAirportHome} from './airport.js';

export const MAP_SIZE=33, MAP_RING_CELLS=12, MAP_SAMPLE_BUDGET=97, RADIO_WIDTH=47;
const CACHE_TTL=1200, RETRY_TICKS=20, CACHE_LIMIT=4096;
const key='skyhawk:gtn750', scans=new Map();
let budgetWindow=-1,queries=0;
function sampleColumn(dimension,x,z,tick){
  const window=Math.floor(tick/4);
  if(window!==budgetWindow){budgetWindow=window;queries=0;}
  if(queries>=MAP_SAMPLE_BUDGET)return {deferred:true};
  queries++;
  let color='0';try{color=terrainColor(surfaceBlock(dimension,x,z));}catch{}
  return {color};
}
const terrainLoader=new TerrainLoader(()=>world.tickingAreaManager,sampleColumn);
system.runInterval(()=>terrainLoader.tick(system.currentTick),1);
export function readAvionics(plane){
  let saved;try{saved=JSON.parse(plane.getDynamicProperty(key)??'{}');}catch{saved={};}
  return {com:123,comStandby:122.75,nav:123,navStandby:122.75,squawk:'1200',identUntil:0,...saved,
    mapRevision:2,range:saved.mapRevision===2?Math.max(1,Math.min(300,saved.range??300)):300};
}
export function writeAvionics(plane,state){plane.setDynamicProperty(key,JSON.stringify(state));}
export function parseFrequency(value,kind){
  if(!/^\d{3}\.\d{2,3}$/.test(String(value).trim()))throw Error('Enter a frequency such as 123.00.');
  const khz=Math.round(Number(value)*1000);
  if(kind==='com'){
    if(khz<118000||khz>136975||khz%25)throw Error('COM uses 118.000–136.975 MHz in 25 kHz steps.');
  }else if(khz<108000||khz>117950||khz%50)throw Error('NAV uses 108.00–117.95 MHz in 50 kHz steps.');
  return khz/1000;
}
export function parseSquawk(value){
  if(!/^[0-7]{4}$/.test(value))throw Error('Squawk needs four digits, each from 0 to 7.');
  return value;
}
export function isWaterSurface(block){
  // Aquatic plants can be returned by the heightmap instead of the water they
  // occupy. Their color must describe the water surface, not their own texture.
  return /^(?:minecraft:)?(?:water|flowing_water|bubble_column|seagrass|tall_seagrass|kelp|kelp_plant)$/.test(block?.typeId??'');
}
export function terrainColor(block){
  const id=block?.typeId??'';
  if(!id)return '0';
  if(isWaterSurface(block))return '1';
  const shade=id.replace(/^minecraft:/,'').match(/^(white|light_gray|gray|black|red|orange|yellow|lime|green|cyan|light_blue|blue|purple|magenta|pink|brown)_(?:concrete(?:_powder)?|wool|carpet|terracotta|glazed_terracotta|stained_glass(?:_pane)?|shulker_box)$/);
  if(shade)return {white:'a',light_gray:'p',gray:'c',black:'9',red:'e',orange:'f',yellow:'b',lime:'i',green:'o',cyan:'k',light_blue:'h',blue:'m',purple:'l',magenta:'g',pink:'j',brown:'n'}[shade[1]];
  if(/black_concrete|blackstone|coal_block|deepslate/.test(id))return '9';
  if(/white_concrete|white_wool|quartz/.test(id))return 'a';
  if(/snow/.test(id))return '3';
  if(/yellow_concrete|yellow_wool|gold_block/.test(id))return 'b';
  if(/gray_concrete|grey_concrete/.test(id))return 'c';
  if(/ice/.test(id))return 'd';
  if(/sand|end_stone/.test(id))return '2';
  if(/leaves/.test(id))return '4';
  if(/log|wood|planks|bookshelf|crafting_table|chest|(?:oak|spruce|birch|jungle|acacia|mangrove|cherry|bamboo)_(?:stairs|slab|fence|door|trapdoor)/.test(id))return '6';
  if(/grass|moss/.test(id))return '5';
  if(/dirt|mud|terracotta/.test(id))return '6';
  if(/lava|magma|netherrack/.test(id))return '7';
  return '8';
}
export function surfaceBlock(dimension,x,z){
  // Bedrock's solid heightmap can return the sea floor. Its immediately
  // adjacent liquid identifies the visible water/lava column without a scan.
  const solid=dimension.getTopmostBlock({x,z});
  if(solid&&dimension.getBlock&&solid.location.y+1<dimension.heightRange.max){
    const above=dimension.getBlock({x,y:solid.location.y+1,z});
    if(above?.isLiquid||isWaterSurface(above)||/lava|snow/.test(above?.typeId??''))return above;
  }
  return solid;
}
// A world-aligned sample grid lets movement reuse overlapping cells exactly.
// Reproject every update; only exposed edges need new block queries. Cells that
// age out are refreshed gradually so terrain edits and unloaded chunks recover.
export function terrainSnapshot(plane,range,tick){
  let scan=scans.get(plane.id);
  if(!scan||scan.range!==range||scan.dimension!==plane.dimension.id){
    scan={range,dimension:plane.dimension.id,cache:new Map()};scans.set(plane.id,scan);
  }
  const step=range/MAP_RING_CELLS,half=(MAP_SIZE-1)/2;
  const cx=Math.round(plane.location.x/step),cz=Math.round(plane.location.z/step);
  const keys=[],pending=new Map();
  for(let row=0;row<MAP_SIZE;row++)for(let col=0;col<MAP_SIZE;col++){
    const x=Math.floor((cx+col-half)*step),z=Math.floor((cz+row-half)*step),key=x+','+z;
    const old=scan.cache.get(key);keys.push(key);
    if(old)old.used=tick;
    if(!old||tick-old.at>=(old.color==='0'?RETRY_TICKS:CACHE_TTL)){
      if(!pending.has(key))pending.set(key,{key,x,z,missing:!old,rank:Math.abs(col-half)+Math.abs(row-half)});
    }
  }
  // Missing cells first (usually the leading edge); center first on a cold map.
  const work=[...pending.values()].sort((a,b)=>Number(b.missing)-Number(a.missing)||a.rank-b.rank);
  for(const cell of work.slice(0,MAP_SAMPLE_BUDGET)){
    const result=sampleColumn(plane.dimension,cell.x,cell.z,tick);
    if(result.deferred)break;
    const color=result.color;
    scan.cache.set(cell.key,{color,at:tick,used:tick});
  }
  // Refresh the queue from the current view, not only when a failed column's
  // retry timer expires. The loader drops requests when a pilot stops using it.
  for(let i=0;i<keys.length;i++){
    const key=keys[i],entry=scan.cache.get(key);
    if(entry?.color==='0'){
      const [x,z]=key.split(',').map(Number);
      terrainLoader.request(plane.dimension,x,z,tick,plane.id,(color,at)=>{
        if(scans.get(plane.id)===scan)scan.cache.set(key,{color,at,used:at});
      });
    }
  }
  for(const [key,value] of scan.cache)if(tick-value.used>200)scan.cache.delete(key);
  while(scan.cache.size>CACHE_LIMIT)scan.cache.delete(scan.cache.keys().next().value);
  scan.lastTick=tick;
  for(const [id,old] of scans)if(tick-old.lastTick>200)scans.delete(id);
  const cells=keys.map(key=>scan.cache.get(key)?.color??'0');
  scan.coverage=Math.round(cells.filter(color=>color!=='0').length/cells.length*100);
  return cells.join('');
}
export function mapHeading(yaw,forward){
  const angle=forward?Math.atan2(forward.x,-forward.z)*180/Math.PI:yaw+180;
  return 'h'+(Math.round(((angle%360+360)%360)/10)%36).toString(36);
}
export function runwayBearing(plane){
 const home=getAirportHome(plane);
 if(!home||home.dimension!==plane.dimension.id)return 'off';
 const dx=home.location.x-plane.location.x,dz=home.location.z-plane.location.z;
 if(Math.hypot(dx,dz)<2)return 'off';
 // A letter prefix prevents JSON UI from coercing bearings such as 018 to a number.
 return 'b'+String(Math.round((Math.atan2(dx,-dz)*180/Math.PI+360)%360/5)%72).padStart(2,'0');
}
export function avionicsText(plane,tick,flight){
  const s=readAvionics(plane),freq=v=>v.toFixed(3).replace(/0$/,''),pad=(v,n)=>String(v).padEnd(n,' ');
  return pad(freq(s.com),7)+pad(freq(s.comStandby),7)+pad(freq(s.nav),7)+pad(freq(s.navStandby),7)
    +s.squawk+pad(tick<s.identUntil?'IDENT':'ALT',5)+pad(s.range,3)+'GTN2|'
    +mapHeading(plane.getRotation().y,flight?.attitude?.forward)+terrainSnapshot(plane,s.range,tick)
    +pad(scans.get(plane.id).coverage===100?'':(terrainLoader.blocked?'MAP LOAD WAIT ':'MAP LOADING ')+scans.get(plane.id).coverage+'%',24)+runwayBearing(plane)+pad(Math.round(flight?.flaps??plane.getDynamicProperty('skyhawk:flaps')??0),3);
}
export async function showAvionics(player,plane,onReset=()=>{}){
  const ensure=()=>{
    const riders=plane.getComponent('minecraft:rideable')?.getRiders()??[];
    if(riders.some(r=>r.id!==player.id))throw Error('That plane has another pilot.');
    if(player.dimension.id!==plane.dimension.id||Math.hypot(player.location.x-plane.location.x,player.location.z-plane.location.z)>24)throw Error('Stay near your aircraft to use its avionics.');
  };
  while(true){
    ensure();const s=readAvionics(plane);
    const r=await new ActionFormData().title('Garmin 750Xi')
      .body(`MAP · North up · Ring ${s.range} m\nCOM ${s.com.toFixed(3)} / STBY ${s.comStandby.toFixed(3)}\nNAV ${s.nav.toFixed(3)} / STBY ${s.navStandby.toFixed(3)}\nXPDR ${s.squawk} · ${system.currentTick<s.identUntil?'IDENT':'ALT'}`)
      .button('Map: Zoom in (−1 m)').button('Map: Zoom out (+1 m)').button('Map: Set ring distance')
      .button('COM: Tune standby').button('COM: Swap active / standby')
      .button('NAV: Tune standby').button('NAV: Swap active / standby')
      .button('XPDR: Set squawk').button('XPDR: IDENT (18 seconds)').button('Back to flight')
      .button('Go back to runway').show(player);
    if(r.canceled||r.selection===9)return;
    ensure();const state=readAvionics(plane);
    try{
      if(r.selection===10){await resetAircraft(plane,player,onReset);return;}
      if(r.selection<2)state.range=Math.max(1,Math.min(300,state.range+(r.selection===0?-1:1)));
      if(r.selection===4)[state.com,state.comStandby]=[state.comStandby,state.com];
      if(r.selection===6)[state.nav,state.navStandby]=[state.navStandby,state.nav];
      if(r.selection===8)state.identUntil=system.currentTick+360;
      if([2,3,5,7].includes(r.selection)){
        const field={2:'range',3:'comStandby',5:'navStandby',7:'squawk'}[r.selection];
        const label={2:'Ring radius in meters (1–300)',3:'COM standby MHz (118–136.975, 25 kHz)',5:'NAV standby MHz (108–117.95, 50 kHz)',7:'Squawk (four digits, 0–7)'}[r.selection];
        const input=await new ModalFormData().title('750Xi · '+label).textField(label,'Enter value',{defaultValue:String(state[field])}).show(player);
        if(input.canceled)continue;
        ensure();const value=String(input.formValues[0]).trim();
        if(field==='range'){
          if(!/^\d+$/.test(value)||+value<1||+value>300)throw Error('Ring distance must be a whole number from 1 to 300 m.');
          state.range=+value;
        }else state[field]=field==='squawk'?parseSquawk(value):parseFrequency(value,r.selection===3?'com':'nav');
      }
      writeAvionics(plane,state);
    }catch(error){player.sendMessage('§e[750Xi] '+error.message);}
  }
}
