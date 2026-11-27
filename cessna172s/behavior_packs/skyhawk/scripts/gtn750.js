import {system} from '@minecraft/server';
import {ActionFormData,ModalFormData} from '@minecraft/server-ui';

export const MAP_SIZE=17, RADIO_WIDTH=46;
const key='skyhawk:gtn750', scans=new Map();
export function readAvionics(plane){
  let saved;try{saved=JSON.parse(plane.getDynamicProperty(key)??'{}');}catch{saved={};}
  return {com:123,comStandby:122.75,nav:123,navStandby:122.75,squawk:'1200',range:30,identUntil:0,...saved};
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
export function terrainColor(block){
  const id=block?.typeId??'';
  if(!id)return '0';
  if(/black_concrete|blackstone|coal_block|deepslate/.test(id))return '9';
  if(/white_concrete|white_wool|snow|quartz/.test(id))return 'a';
  if(/yellow_concrete|yellow_wool|gold_block/.test(id))return 'b';
  if(/gray_concrete|grey_concrete/.test(id))return 'c';
  if(/water|ice/.test(id))return '1';
  if(/sand|end_stone/.test(id))return '2';
  if(/snow|quartz/.test(id))return '3';
  if(/leaves|log|wood/.test(id))return '4';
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
    if(above?.isLiquid||/water|lava/.test(above?.typeId??''))return above;
  }
  return solid;
}
// Freeze each sweep's origin, then publish it atomically. Never mix samples
// collected around different aircraft positions. At most 97 columns per update.
export function terrainSnapshot(plane,range,tick){
  let scan=scans.get(plane.id);
  if(!scan||scan.range!==range||scan.dimension!==plane.dimension.id){
    scan={range,dimension:plane.dimension.id,published:'0'.repeat(MAP_SIZE*MAP_SIZE),next:0};scans.set(plane.id,scan);
  }
  if(scan.next===0){scan.origin={x:plane.location.x,z:plane.location.z};scan.cells=[];}
  for(let count=0;count<97&&scan.next<MAP_SIZE*MAP_SIZE;count++,scan.next++){
    const i=scan.next,x=scan.origin.x+(i%MAP_SIZE-8)*range/6,z=scan.origin.z+(Math.floor(i/MAP_SIZE)-8)*range/6;
    try{
      const block=surfaceBlock(plane.dimension,Math.floor(x),Math.floor(z));
      scan.cells.push(terrainColor(block));
    }
    catch{scan.cells.push('0');} // Unloaded terrain is unknown, never fabricated.
  }
  if(scan.next===MAP_SIZE*MAP_SIZE){scan.published=scan.cells.join('');scan.next=0;}
  scan.lastTick=tick;
  for(const [id,old] of scans)if(tick-old.lastTick>200)scans.delete(id);
  return scan.published;
}
export function mapHeading(yaw,forward){
  const angle=forward?Math.atan2(forward.x,-forward.z)*180/Math.PI:yaw+180;
  return String(Math.round(((angle%360+360)%360)/10)%36).padStart(2,'0');
}
export function avionicsText(plane,tick,flight){
  const s=readAvionics(plane),freq=v=>v.toFixed(3).replace(/0$/,''),pad=(v,n)=>String(v).padEnd(n,' ');
  return pad(freq(s.com),7)+pad(freq(s.comStandby),7)+pad(freq(s.nav),7)+pad(freq(s.navStandby),7)
    +s.squawk+pad(tick<s.identUntil?'IDENT':'ALT',5)+pad(s.range,2)+'GTN1|'
    +mapHeading(plane.getRotation().y,flight?.attitude?.forward)+terrainSnapshot(plane,s.range,tick);
}
export async function showAvionics(player,plane){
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
      .button('XPDR: Set squawk').button('XPDR: IDENT (18 seconds)').button('Back to flight').show(player);
    if(r.canceled||r.selection===9)return;
    ensure();const state=readAvionics(plane);
    try{
      if(r.selection<2)state.range=Math.max(1,Math.min(30,state.range+(r.selection===0?-1:1)));
      if(r.selection===4)[state.com,state.comStandby]=[state.comStandby,state.com];
      if(r.selection===6)[state.nav,state.navStandby]=[state.navStandby,state.nav];
      if(r.selection===8)state.identUntil=system.currentTick+360;
      if([2,3,5,7].includes(r.selection)){
        const field={2:'range',3:'comStandby',5:'navStandby',7:'squawk'}[r.selection];
        const label={2:'Ring radius in meters (1–30)',3:'COM standby MHz (118–136.975, 25 kHz)',5:'NAV standby MHz (108–117.95, 50 kHz)',7:'Squawk (four digits, 0–7)'}[r.selection];
        const input=await new ModalFormData().title('750Xi · '+label).textField(label,'Enter value',{defaultValue:String(state[field])}).show(player);
        if(input.canceled)continue;
        ensure();const value=String(input.formValues[0]).trim();
        if(field==='range'){
          if(!/^\d+$/.test(value)||+value<1||+value>30)throw Error('Ring distance must be a whole number from 1 to 30 m.');
          state.range=+value;
        }else state[field]=field==='squawk'?parseSquawk(value):parseFrequency(value,r.selection===3?'com':'nav');
      }
      writeAvionics(plane,state);
    }catch(error){player.sendMessage('§e[750Xi] '+error.message);}
  }
}
