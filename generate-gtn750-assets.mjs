import fs from 'node:fs';
import {PNG} from 'pngjs';
const root='cessna172s/resource_packs/skyhawk',dir=root+'/textures/ui/skyhawk/gtn750';
const mapSize=33,cellSize=136/mapSize,ringRadius=12*cellSize;
fs.mkdirSync(dir,{recursive:true});
function raster(name,w,h,paint){
  const p=new PNG({width:w,height:h});
  const dot=(x,y,c)=>{x=Math.round(x);y=Math.round(y);if(x<0||y<0||x>=w||y>=h)return;const i=(y*w+x)*4;p.data.set([...c,c[3]??255].slice(0,4),i);};
  const rect=(x,y,r,b,c)=>{for(let j=y;j<b;j++)for(let i=x;i<r;i++)dot(i,j,c);};
  paint(dot,rect);fs.writeFileSync(dir+'/'+name+'.png',PNG.sync.write(p));
}
const palette=[[27,33,43],[29,80,154],[203,182,116],[225,235,235],[30,91,49],[87,136,69],[126,94,63],[183,66,41],[139,141,140],[25,27,30],[245,245,231],[244,201,35],[76,80,84],[173,204,225],
 [174,49,43],[220,118,35],[173,65,171],[86,161,202],[119,180,47],[219,133,158],[31,125,139],[124,63,168],[48,68,155],[110,77,48],[69,97,41],[158,158,149]];
palette.forEach((c,i)=>raster('tile_'+i.toString(36),2,2,(d,r)=>r(0,0,2,2,c)));
raster('bezel',166,222,(d,r)=>{
 r(0,0,166,222,[22,24,27]);r(3,3,163,219,[57,61,66]);r(6,13,160,214,[5,9,15]);
 for(const x of [9,84]){
  r(x,16,x+73,56,[111,126,140]);r(x+1,17,x+72,55,[10,17,25]);
  r(x+1,35,x+72,36,[111,126,140]);
 }
 r(9,201,157,212,[29,42,56]);
});
raster('ring',136,136,(d)=>{
 for(let y=0;y<136;y++)for(let x=0;x<136;x++){
  const radius=Math.hypot(x-68,y-68);
  if(Math.abs(radius-ringRadius)<.65)d(x,y,[242,244,229]);
 }
 for(let a=0;a<360;a+=30)for(let r=ringRadius-4;r<=ringRadius;r++)d(68+Math.sin(a*Math.PI/180)*r,68-Math.cos(a*Math.PI/180)*r,[255,255,255]);
});
for(let h=0;h<36;h++)raster('plane_h'+h.toString(36),20,20,d=>{
 const angle=h*10*Math.PI/180;
 for(let y=-8;y<=8;y++)for(let x=-8;x<=8;x++){
  // Pointed nose at north; swept wings and small tail identify the direction.
  if((Math.abs(x)<=1&&y>=-8&&y<=6)||(y>=-1&&y<=2&&Math.abs(x)<=7-Math.abs(y))||(y>=5&&y<=6&&Math.abs(x)<=3))
    d(10+x*Math.cos(angle)-y*Math.sin(angle),10+x*Math.sin(angle)+y*Math.cos(angle),[36,241,255]);
 }
});
// North-up guidance ray, clipped to the map boundary; transparent when no destination exists.
raster('runway_off',136,136,()=>{});
for(let h=0;h<72;h++)raster('runway_b'+String(h).padStart(2,'0'),136,136,d=>{
 const a=h*5*Math.PI/180,dx=Math.sin(a),dy=-Math.cos(a);
 for(let r=0;r<97;r+=.25){
  const x=68+dx*r,y=68+dy*r;
  if(x<1||x>134||y<1||y>134)break;
  d(x,y,[255,40,220]);
 }
});
const hudPath=root+'/ui/hud_screen.json',hud=JSON.parse(fs.readFileSync(hudPath,'utf8'));
const controls=[],at=(name,obj,x,y,w,h,layer=100)=>controls.push({[name]:{...obj,size:[w,h],offset:[x,y],anchor_from:'top_left',anchor_to:'top_left',layer}});
const image=name=>({type:'image',texture:'textures/ui/skyhawk/gtn750/'+name});
const slice=(start,end)=>`(('%.${end}s' * #flight_data) - ('%.${start}s' * #flight_data))`;
const bind=(source,target)=>({binding_type:'view',source_property_name:source,target_property_name:target});
function label(name,text,x,y,w,scale=.55,color=[1,1,1]){
 at(name,{type:'label',text,localize:false,font_scale_factor:scale,color,shadow:true},x,y,w,9,105);
}
function field(name,start,end,x,y,w,color=[.2,1,.3]){
 const ink=color[0]>.9?'§f':color[2]>.8?'§b':'§a';
 // Keep numeric telemetry as text, matching the working G5's two-step binding.
 at(name,{type:'label',text:'#text',localize:false,font_scale_factor:.75,color,property_bag:{'#flight_data':'$actionbar_text','#field':'','#text':''},bindings:[bind(`(('${ink}' + ('%.${end}s' * #flight_data)) - ('%.${start}s' * #flight_data))`,'#field'),bind('#field','#text')]},x,y,w,10,106);
}
at('bezel',image('bezel'),0,0,166,222);
label('brand','GARMIN 750Xi',37,3,100,.55);
label('com_label','COM',12,17,30,.45);
field('com_active',77,84,12,24,67);
label('com_swap','↕',65,29,10,.5);
label('com_stby_label','STBY',12,36,30,.4);
field('com_standby',84,91,12,44,67,[.2,.9,1]);
label('nav_label','NAV',87,17,30,.45);
field('nav_active',91,98,87,24,67);
label('nav_swap','↕',140,29,10,.5);
label('nav_stby_label','STBY',87,36,30,.4);
field('nav_standby',98,105,87,44,67,[1,1,1]);
const tiles=[];
for(let i=0;i<mapSize*mapSize;i++)tiles.push({['cell_'+i]:{type:'image',texture:'#texture',size:[cellSize,cellSize],offset:[i%mapSize*cellSize,Math.floor(i/mapSize)*cellSize],anchor_from:'top_left',anchor_to:'top_left',property_bag:{'#flight_data':'$actionbar_text'},bindings:[bind(slice(124+i,125+i),'#tile'),bind("('textures/ui/skyhawk/gtn750/tile_' + #tile)",'#texture')]}});
at('map',{type:'panel',clips_children:true,controls:tiles},15,59,136,136,101);
at('runway_guidance',{type:'image',texture:'#texture',property_bag:{'#flight_data':'$actionbar_text'},bindings:[bind(slice(1237,1240),'#bearing'),bind("('textures/ui/skyhawk/gtn750/runway_' + #bearing)",'#texture')]},15,59,136,136,103);
at('range_ring',image('ring'),15,59,136,136,102);
at('aircraft',{type:'image',texture:'#texture',property_bag:{'#flight_data':'$actionbar_text'},bindings:[bind(slice(122,124),'#heading'),bind("('textures/ui/skyhawk/gtn750/plane_' + #heading)",'#texture')]},73,117,20,20,104);
label('north','N',77,60,12,.6);
field('map_loading',1213,1237,19,69,128,[1,1,1]);
label('ring_caption','RING',19,182,25,.45);
field('range',114,117,43,182,24,[1,1,1]);label('meters','m',69,182,10,.5);
label('xpdr_label','XPDR',12,202,24,.45);
field('squawk',105,109,37,201,33);
field('ident',109,114,76,201,40);
label('ident_control','IDENT',119,202,36,.5,[.2,.9,1]);
label('hint','Toolkit: 750Xi controls',21,213,130,.45,[.65,.75,.85]);
const scale=.65;
function compact(items){for(const entry of items){const c=Object.values(entry)[0];for(const k of ['size','offset'])if(c[k])c[k]=c[k].map(n=>typeof n==='number'?+(n*scale).toFixed(3):n);if(c.font_scale_factor)c.font_scale_factor*=scale;if(c.controls)compact(c.controls);}}
compact(controls);
const panel={type:'panel',size:[166*scale,222*scale],anchor_from:'bottom_right',anchor_to:'bottom_right',offset:[-8,-8],property_bag:{'#flight_data':'$actionbar_text'},bindings:[bind(`(${slice(117,122)} = 'GTN2|')`,'#visible')],controls};
const list=hud.hud_actionbar_text.controls;
const old=list.findIndex(c=>c.gtn750);if(old>=0)list.splice(old,1);
list.push({gtn750:panel});
list.find(c=>c.regular).regular.bindings[0].source_property_name="(not ('%.5s' * #flight_data = 'G5T1|') and not ('%.5s' * #flight_data = 'G5OFF'))";
fs.writeFileSync(hudPath,JSON.stringify(hud,null,2)+'\n');
console.log('Generated 750Xi HUD, terrain palette, range ring and 36 aircraft headings.');
