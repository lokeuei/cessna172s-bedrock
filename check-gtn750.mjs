import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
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
const ctx={system:{get currentTick(){return clock;}},ActionFormData:ActionForm,ModalFormData:ModalForm};
vm.createContext(ctx);vm.runInContext(source,ctx);
const dimension={id:'minecraft:overworld',getTopmostBlock:p=>{sampled.push(p);return {typeId:p.x<0?'minecraft:water':'minecraft:grass_block'};}};
const plane={id:'plane',dimension,location:{x:0,y:70,z:0},getRotation:()=>({y:180}),getDynamicProperty:k=>values.get(k),setDynamicProperty:(k,v)=>values.set(k,v),getComponent:()=>({getRiders:()=>[]})};
const player={id:'pilot',dimension,location:{x:0,y:70,z:0},sendMessage:()=>{}};
let state=ctx.readAvionics(plane);
assert.equal(state.com,123);assert.equal(state.navStandby,122.75);assert.equal(state.squawk,'1200');
assert.equal(ctx.parseFrequency('123.025','com'),123.025);
assert.equal(ctx.parseFrequency('117.95','nav'),117.95);
for(const value of ['137.00','117.975','123.01','123x','Infinity'])assert.throws(()=>ctx.parseFrequency(value,'com'));
assert.throws(()=>ctx.parseFrequency('123.00','nav'));
assert.equal(ctx.parseSquawk('0077'),'0077');
for(const value of ['8888','123','12000','12a0'])assert.throws(()=>ctx.parseSquawk(value));
for(let n=0;n<3;n++)ctx.terrainSnapshot(plane,12,n*4);
assert.equal(sampled.length,289);
assert.equal(sampled[144].x,0);assert.equal(sampled[144].z,0);
assert.equal(sampled[150].x,12,'six tile spacings equal ring radius');
const map=ctx.terrainSnapshot(plane,12,40);
assert.equal(map.length,289);assert(map.includes('1'));assert(map.includes('5'));
assert.equal(ctx.terrainSnapshot(plane,1,44),'0'.repeat(289),'zoom clears old-scale data');
dimension.getTopmostBlock=()=>{throw Error('unloaded');};
for(let n=0;n<3;n++)ctx.terrainSnapshot(plane,30,50+n*4);
assert.equal(ctx.terrainSnapshot(plane,30,90),'0'.repeat(289));
async function choose(button,value){selection=[{selection:button},{canceled:true}];if(value!==undefined)input=[{formValues:[value]}];await ctx.showAvionics(player,plane);}
await choose(3,'123.025');await choose(4);state=ctx.readAvionics(plane);assert.equal(state.com,123.025);assert.equal(state.comStandby,123);
await choose(5,'110.50');await choose(6);assert.equal(ctx.readAvionics(plane).nav,110.5);
await choose(7,'0077');assert.equal(ctx.readAvionics(plane).squawk,'0077');
await choose(2,'1');await choose(0);assert.equal(ctx.readAvionics(plane).range,1);
await choose(2,'30');await choose(1);assert.equal(ctx.readAvionics(plane).range,30);
await choose(8);assert.equal(ctx.readAvionics(plane).identUntil,460);
const payload=ctx.avionicsText(plane,clock);assert.equal(payload.length,335);assert.equal(payload.slice(39,44),'GTN1|');assert.equal(payload.slice(44,46),'00');assert.equal(payload.slice(32,37),'IDENT');
clock=461;assert.equal(ctx.avionicsText(plane,clock).slice(32,37),'ALT  ');
const hud=JSON.parse(fs.readFileSync('cessna172s/resource_packs/skyhawk/ui/hud_screen.json','utf8'));
const panel=hud.hud_actionbar_text.controls.find(c=>c.gtn750).gtn750;
assert.equal(panel.anchor_to,'bottom_right');assert(panel.size[1]<149,'750Xi fits within the G5 height');
assert.equal(panel.controls.find(c=>c.map).map.controls.length,289);
assert(panel.bindings[0].source_property_name.includes('%.121s'));
for(const c of panel.controls.find(c=>c.map).map.controls){
 const cell=Object.values(c)[0];assert.equal(cell.size[0],5.2);
}
for(const [yaw,forward,expected] of [[180,{x:0,z:-1},'00'],[-90,{x:1,z:0},'09'],[0,{x:0,z:1},'18'],[90,{x:-1,z:0},'27']]){
 assert.equal(ctx.mapHeading(yaw,forward),expected);assert.equal(ctx.mapHeading(yaw),expected);
}
assert.equal(ctx.terrainColor({typeId:'minecraft:black_concrete'}),'9');
assert.equal(ctx.terrainColor({typeId:'minecraft:white_concrete'}),'a');
const ocean={heightRange:{max:320},getTopmostBlock:()=>({typeId:'minecraft:stone',location:{y:35}}),getBlock:p=>({typeId:p.y===36?'minecraft:water':'minecraft:air'})};
assert.equal(ctx.surfaceBlock(ocean,0,0).typeId,'minecraft:water','ocean must display water above the solid sea floor');
assert.equal(ctx.terrainColor(ctx.surfaceBlock(ocean,0,0)),'1');
for(const name of ['com_active','com_standby','nav_active','nav_standby','range','squawk']){
 const field=panel.controls.find(c=>c[name])[name];assert.equal(field.bindings.length,2,'numeric fields use a string conversion binding');
 assert(field.bindings[0].source_property_name.includes("(('§"),'prefix before extracting numeric text prevents lost decimals and leading zeroes');
}
console.log('PASS 750Xi defaults, channel validation, standby transfer, octal squawk, zoom bounds, IDENT expiry, real terrain sampling, unloaded chunks, heading and HUD protocol');
