import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {PNG} from 'pngjs';
import {TerrainLoader} from './cessna172s/behavior_packs/skyhawk/scripts/terrain-loader.js';
const source=fs.readFileSync('cessna172s/behavior_packs/skyhawk/scripts/gtn750.js','utf8').replace(/^import .*;\r?\n/gm,'').replace(/export /g,'');
const values=new Map(),sampled=[];
let selection=[],input=[],clock=100;
class ActionForm{
 title(){return this;}body(){return this;}button(){return this;}
 async show(){return selection.shift()??{canceled:true};}
}
class ModalForm extends ActionForm{
 textField(){return this;}async show(){return input.shift();}
}
let backgroundTick,runwayReturns=0,flightClears=0;
let runwayHome;
const ctx={getAirportHome:()=>runwayHome,TerrainLoader,world:{},system:{get currentTick(){return clock;},runInterval:fn=>{backgroundTick=fn;}},ActionFormData:ActionForm,ModalFormData:ModalForm,
 resetAircraft:async(aircraft,pilot,onReset)=>{assert.equal(aircraft,plane);assert.equal(pilot,player);onReset(aircraft);runwayReturns++;return true;}};
vm.createContext(ctx);vm.runInContext(source,ctx);
const dimension={id:'minecraft:overworld',getTopmostBlock:p=>{sampled.push(p);return {typeId:p.x<0?'minecraft:water':'minecraft:grass_block'};}};
const plane={id:'plane',dimension,location:{x:0,y:70,z:0},getRotation:()=>({y:180}),getDynamicProperty:k=>values.get(k),setDynamicProperty:(k,v)=>values.set(k,v),getComponent:()=>({getRiders:()=>[]})};
const player={id:'pilot',dimension,location:{x:0,y:70,z:0},sendMessage:()=>{}};
let state=ctx.readAvionics(plane);
assert.equal(state.com,123);assert.equal(state.navStandby,122.75);assert.equal(state.squawk,'1200');
assert.equal(state.range,300,'new map starts at a 300 m ring');
assert.equal(ctx.parseFrequency('123.025','com'),123.025);
assert.equal(ctx.parseFrequency('117.95','nav'),117.95);
for(const value of ['137.00','117.975','123.01','123x','Infinity'])assert.throws(()=>ctx.parseFrequency(value,'com'));
assert.throws(()=>ctx.parseFrequency('123.00','nav'));
assert.equal(ctx.parseSquawk('0077'),'0077');
for(const value of ['8888','123','12000','12a0'])assert.throws(()=>ctx.parseSquawk(value));
for(let n=0;n<12;n++){
 const before=sampled.length;ctx.terrainSnapshot(plane,12,n*4);
 assert(sampled.length-before<=97,'all updates respect the sampling budget');
}
assert.equal(sampled.length,1089);
assert.equal(sampled[0].x,0);assert.equal(sampled[0].z,0,'cold map prioritizes aircraft center');
assert(sampled.some(p=>p.x===12&&p.z===0),'twelve tile spacings equal ring radius');
const map=ctx.terrainSnapshot(plane,12,48);
assert.equal(sampled.length,1089,'stationary map reuses every sample');
assert.equal(map.length,1089);assert(!map.includes('0'));assert(map.includes('1'));assert(map.includes('5'));
plane.location.x=.4;
ctx.terrainSnapshot(plane,12,50);assert.equal(sampled.length,1089,'sub-cell movement keeps samples aligned for reuse');
plane.location.x=1;
let before=sampled.length;const east=ctx.terrainSnapshot(plane,12,52);
assert.equal(sampled.length-before,33,'one-cell eastward shift samples only one new column');
for(let y=0;y<33;y++)for(let x=0;x<32;x++)assert.equal(east[y*33+x],map[y*33+x+1]);
plane.location.x=2;plane.location.z=1;
before=sampled.length;ctx.terrainSnapshot(plane,12,56);
assert.equal(sampled.length-before,65,'diagonal shift samples a row and column without duplicating the corner');
plane.location.x=0;plane.location.z=0;
before=sampled.length;assert.equal(ctx.terrainSnapshot(plane,12,60),map);
assert.equal(sampled.length-before,0,'turning back reuses recently visited terrain');
plane.location.x=-1;
before=sampled.length;const west=ctx.terrainSnapshot(plane,12,62);
assert.equal(sampled.length-before,33,'westward flight samples the opposite edge');
for(let y=0;y<33;y++)for(let x=1;x<33;x++)assert.equal(west[y*33+x],map[y*33+x-1]);
plane.location.x=1000;plane.location.z=-1000;
before=sampled.length;const jumped=ctx.terrainSnapshot(plane,12,64);
assert(sampled.length-before<=97);assert(jumped.includes('0'),'teleport never stretches old terrain across the new location');
plane.location.x=0;plane.location.z=0;
before=sampled.length;ctx.terrainSnapshot(plane,12,1300);
assert.equal(sampled.length-before,97,'old cached terrain refreshes within the same budget');
ctx.terrainSnapshot(plane,1,1304);
assert(sampled.length-before<=122,'sub-block sample coordinates share cached Minecraft columns');
dimension.getTopmostBlock=()=>{throw Error('unloaded');};
for(let n=0;n<12;n++)ctx.terrainSnapshot(plane,30,1310+n*4);
assert.equal(ctx.terrainSnapshot(plane,30,1360),'0'.repeat(1089));
dimension.getTopmostBlock=p=>({typeId:'minecraft:grass_block'});
assert(ctx.terrainSnapshot(plane,30,1384).includes('5'),'unloaded cells retry after chunks become available');
plane.dimension={...dimension,id:'minecraft:the_end'};
assert(ctx.terrainSnapshot(plane,30,1388).includes('0'),'dimension changes clear old terrain');
plane.dimension=dimension;
async function choose(button,value){selection=[{selection:button},{canceled:true}];if(value!==undefined)input=[{formValues:[value]}];await ctx.showAvionics(player,plane);}
await choose(3,'123.025');await choose(4);state=ctx.readAvionics(plane);assert.equal(state.com,123.025);assert.equal(state.comStandby,123);
await choose(5,'110.50');await choose(6);assert.equal(ctx.readAvionics(plane).nav,110.5);
await choose(7,'0077');assert.equal(ctx.readAvionics(plane).squawk,'0077');
await choose(2,'1');await choose(0);assert.equal(ctx.readAvionics(plane).range,1);
await choose(2,'300');await choose(1);assert.equal(ctx.readAvionics(plane).range,300);
await choose(2,'301');assert.equal(ctx.readAvionics(plane).range,300,'reject out-of-range zoom');
await choose(8);assert.equal(ctx.readAvionics(plane).identUntil,460);
assert.equal(ctx.runwayBearing(plane),'off');
for(const [x,z,expected] of [[0,-100,'b00'],[100,0,'b18'],[0,100,'b36'],[-100,0,'b54']]){
 runwayHome={dimension:dimension.id,location:{x:plane.location.x+x,z:plane.location.z+z}};
 assert.equal(ctx.runwayBearing(plane),expected);
}
runwayHome={dimension:'minecraft:nether',location:{x:0,z:0}};assert.equal(ctx.runwayBearing(plane),'off');
runwayHome={dimension:dimension.id,location:{...plane.location}};assert.equal(ctx.runwayBearing(plane),'off');
runwayHome=undefined;
const payload=ctx.avionicsText(plane,clock);assert.equal(payload.length,1166);assert.equal(payload.slice(39,40),'0');assert.equal(payload.slice(40,45),'GTN2|');assert.equal(payload.slice(45,47),'h0');assert.equal(payload.slice(32,37),'IDENT');
clock=461;assert.equal(ctx.avionicsText(plane,clock).slice(32,37),'ALT  ');
selection=[{selection:10}];await ctx.showAvionics(player,plane,()=>flightClears++);
assert.equal(runwayReturns,1);assert.equal(flightClears,1,'runway button must clear the live flight state through the existing reset callback');
const hud=JSON.parse(fs.readFileSync('cessna172s/resource_packs/skyhawk/ui/hud_screen.json','utf8'));
const panel=hud.hud_actionbar_text.controls.find(c=>c.gtn750).gtn750;
assert.equal(panel.anchor_to,'bottom_right');assert(panel.size[1]<149,'750Xi fits within the G5 height');
assert.equal(panel.controls.find(c=>c.map).map.controls.length,1089);
assert(panel.bindings[0].source_property_name.includes('%.122s'));
for(const c of panel.controls.find(c=>c.map).map.controls){
 const cell=Object.values(c)[0];assert.equal(cell.size[0],2.679);
}
for(const [yaw,forward,expected] of [[180,{x:0,z:-1},'h0'],[-90,{x:1,z:0},'h9'],[0,{x:0,z:1},'hi'],[90,{x:-1,z:0},'hr']]){
 assert.equal(ctx.mapHeading(yaw,forward),expected);assert.equal(ctx.mapHeading(yaw),expected);
}
assert.equal(ctx.terrainColor({typeId:'minecraft:black_concrete'}),'9');
assert.equal(ctx.terrainColor({typeId:'minecraft:white_concrete'}),'a');
const ocean={heightRange:{max:320},getTopmostBlock:()=>({typeId:'minecraft:stone',location:{y:35}}),getBlock:p=>({typeId:p.y===36?'minecraft:water':'minecraft:air'})};
assert.equal(ctx.surfaceBlock(ocean,0,0).typeId,'minecraft:water','ocean must display water above the solid sea floor');
assert.equal(ctx.terrainColor(ctx.surfaceBlock(ocean,0,0)),'1');
for(const id of ['water','flowing_water','bubble_column','seagrass','tall_seagrass','kelp','kelp_plant']){
 const submerged={typeId:'minecraft:'+id};
 assert.equal(ctx.terrainColor(submerged),'1',id+' must not produce false land in an ocean');
 const plantedOcean={...ocean,getBlock:()=>submerged};
 assert.equal(ctx.terrainColor(ctx.surfaceBlock(plantedOcean,0,0)),'1','sea-floor covered by '+id+' must show water');
}
assert.equal(ctx.terrainColor({typeId:'minecraft:oak_log'}),'6');
assert.equal(ctx.terrainColor({typeId:'minecraft:oak_leaves'}),'4');
assert.equal(ctx.terrainColor({typeId:'minecraft:oak_stairs'}),'6');
assert.equal(ctx.terrainColor({typeId:'minecraft:packed_ice'}),'d');
assert.equal(ctx.terrainColor(ctx.surfaceBlock({...ocean,getBlock:()=>({typeId:'minecraft:snow_layer'})},0,0)),'3');
const shades=['white','light_gray','gray','black','red','orange','yellow','lime','green','cyan','light_blue','blue','purple','magenta','pink','brown'];
for(const shade of shades)for(const material of ['concrete','concrete_powder','wool','carpet','terracotta','stained_glass']){
 const code=ctx.terrainColor({typeId:'minecraft:'+shade+'_'+material});assert.equal(code.length,1);
 assert(fs.existsSync('cessna172s/resource_packs/skyhawk/textures/ui/skyhawk/gtn750/tile_'+code+'.png'));
 if(!['gray','light_gray'].includes(shade))assert.notEqual(code,'8',shade+' cannot fall through to generic stone');
}
const waterTexture=PNG.sync.read(fs.readFileSync('cessna172s/resource_packs/skyhawk/textures/ui/skyhawk/gtn750/tile_1.png'));
assert.deepEqual([...waterTexture.data.subarray(0,3)],[29,80,154],'water codes resolve to the actual blue HUD texture');
// Independent synthetic ocean: underwater plants and a rocky floor, with just
// one genuine island. This catches the exact false-gray/green-water report.
const oceanDimension={id:'minecraft:overworld',heightRange:{min:-64,max:320},
 getTopmostBlock:p=>({typeId:p.x===0&&p.z===0?'minecraft:grass_block':['minecraft:stone','minecraft:kelp','minecraft:seagrass'][Math.abs(p.x+p.z)%3],location:{y:p.x===0&&p.z===0?64:30}}),
 getBlock:p=>({typeId:p.y===65?'minecraft:air':['minecraft:water','minecraft:kelp','minecraft:seagrass'][Math.abs(p.x+p.z)%3]})};
const oceanPlane={...plane,id:'ocean-color-audit',dimension:oceanDimension,location:{x:0,y:90,z:0}};
let oceanMap;
for(let n=0;n<12;n++)oceanMap=ctx.terrainSnapshot(oceanPlane,300,20000+n*4);
assert.equal(oceanMap[16*33+16],'5','the real island remains land');
assert.equal([...oceanMap].filter(code=>code==='1').length,1088,'every other tile in the ocean is blue, despite plants and a rocky seabed');
console.log('PASS ocean color audit: 1088 blue water tiles, one real island; aquatic plants, snow cover, wood/leaves, ice and all 16 building colors');
for(const name of ['com_active','com_standby','nav_active','nav_standby','range','squawk']){
 const field=panel.controls.find(c=>c[name])[name];assert.equal(field.bindings.length,2,'numeric fields use a string conversion binding');
 assert(field.bindings[0].source_property_name.includes("(('§"),'prefix before extracting numeric text prevents lost decimals and leading zeroes');
}
console.log('PASS 750Xi 33×33 cache: 1089 cold samples, 0 stationary, 33 per cardinal cell shift, 65 diagonal; bounded teleport/expiry/unloaded recovery; 300 m zoom; radios, squawk, IDENT and HUD protocol');

// Reproduce a player's narrow ticking strip, then let the native area manager
// temporarily make distant patches readable. Test the complete loader + cache.
let liveTick=50000,area,created=0,removed=0,reads=0,largestWindow=0,window=-1;
const manager={
 hasCapacity:options=>{
  assert.equal((options.to.x-options.from.x+1)/16,8);
  assert.equal((options.to.z-options.from.z+1)/16,8);return true;
 },
 createTickingArea:(name,options)=>{assert(!area,'only one area can be active');created++;area={name,...options};return Promise.resolve();},
 removeTickingArea:name=>{if(area?.name===name){removed++;area=undefined;}}
};
const distant={id:'minecraft:overworld',heightRange:{min:-64,max:320},getTopmostBlock:p=>{
 const w=Math.floor(liveTick/4);if(w!==window){largestWindow=Math.max(largestWindow,reads);window=w;reads=0;}reads++;
 const natural=Math.abs(p.x)<=50&&p.z>=-400&&p.z<=0;
 const loaded=area&&p.x>=area.from.x&&p.x<=area.to.x&&p.z>=area.from.z&&p.z<=area.to.z;
 if(!natural&&!loaded)throw Error('LocationInUnloadedChunkError');
 return {typeId:'minecraft:grass_block',location:{y:70}};
},getBlock:()=>({typeId:'minecraft:air'})};
let pump;
const live={TerrainLoader,world:{tickingAreaManager:manager},system:{get currentTick(){return liveTick;},runInterval:fn=>{pump=fn;}},ActionFormData:ActionForm,ModalFormData:ModalForm};
vm.createContext(live);vm.runInContext(source,live);
const aircraft={...plane,id:'loader-plane',dimension:distant,location:{x:0,y:80,z:0}};
let view,completeAt;
for(let n=0;n<1500;n++,liveTick++){
 pump();await Promise.resolve();
 if(liveTick%4===0){
  view=live.terrainSnapshot(aircraft,300,liveTick);
  if(!view.includes('0')){completeAt=n;break;}
 }
}
assert(completeAt!==undefined,'the complete 825 m map must fill beyond the natural ticking strip');
assert.equal(view.length,1089);assert(created>1);assert(!area,'completed patches must be released');assert.equal(created,removed);
assert(Math.max(largestWindow,reads)<=97,'background and foreground share one 97-column budget');
console.log(`PASS narrow-strip reproduction fills all 1089 cells in ${completeAt} mock ticks using ${created} temporary patches, at most 64 loaded chunks and 97 column queries per update`);

let releaseCount=0,resolveLoad;
const waitingManager={hasCapacity:()=>true,createTickingArea:()=>new Promise(resolve=>{resolveLoad=resolve;}),removeTickingArea:()=>{releaseCount++;}};
const waiting=new TerrainLoader(()=>waitingManager,()=>({color:'5'}));
waiting.request(distant,400,400,0,'pilot',()=>{});waiting.tick(0);waiting.tick(61);
assert(!waiting.active,'dismount/stale requests cancel loading');assert.equal(releaseCount,1);
resolveLoad();await Promise.resolve();assert.equal(releaseCount,2,'late loading completion also releases its area');
const denied=new TerrainLoader(()=>({hasCapacity:()=>false}),()=>{throw Error('should not sample');});
denied.request(distant,400,400,0,'pilot',()=>{});denied.tick(0);assert(denied.blocked);assert(!denied.active);
console.log('PASS terrain loader cleans up on dismount and late promises, and backs off without capacity');
let smallArea,smallDone=0,smallCreates=0;
const limitedManager={hasCapacity:o=>(o.to.x-o.from.x+1)<=64,
 createTickingArea:(name,options)=>{assert(!smallArea);smallCreates++;smallArea={name,...options};return Promise.resolve();},
 removeTickingArea:name=>{if(smallArea?.name===name)smallArea=undefined;}};
const limited=new TerrainLoader(()=>limitedManager,(dim,x,z)=>{
 assert(x>=smallArea.from.x&&x<=smallArea.to.x&&z>=smallArea.from.z&&z<=smallArea.to.z);return {color:'5'};
});
limited.request(distant,0,0,0,'pilot',()=>smallDone++);limited.request(distant,100,100,0,'pilot',()=>smallDone++);
for(let n=0;n<12;n++){limited.tick(n);await Promise.resolve();}
assert.equal(smallDone,2);assert.equal(smallCreates,2);assert(!smallArea);
console.log('PASS loader subdivides a patch when the pack has less than 64 chunks of capacity');

// JSON UI may coerce numeric substrings; texture selectors must remain text.
for(let i=0;i<72;i++){
 const a=i*5*Math.PI/180;
 runwayHome={dimension:dimension.id,location:{x:plane.location.x+100*Math.sin(a),z:plane.location.z-100*Math.cos(a)}};
 const token=ctx.runwayBearing(plane);
 assert.match(token,/^b[0-9]{2}$/);
 const texture=PNG.sync.read(fs.readFileSync('cessna172s/resource_packs/skyhawk/textures/ui/skyhawk/gtn750/runway_'+token+'.png'));
 let painted=0;
 for(let j=3;j<texture.data.length;j+=4)if(texture.data[j])painted++;
 assert(painted>40&&painted<300,'guidance must be a thin visible line over a transparent background');
}
console.log('PASS all 72 runway bearings resolve to transparent magenta line textures using nonnumeric HUD tokens');

for(let h=0;h<36;h++){
 const token=ctx.mapHeading(h*10-180);
 assert.match(token,/^h[0-9a-z]$/,'heading texture selector must stay nonnumeric');
 const png=PNG.sync.read(fs.readFileSync('cessna172s/resource_packs/skyhawk/textures/ui/skyhawk/gtn750/plane_'+token+'.png'));
 assert.equal(png.width,20);assert(png.data.some((v,i)=>i%4===3&&v>0));
}
console.log('PASS all 36 aircraft headings use nonnumeric selectors and resolve to visible aircraft textures');
