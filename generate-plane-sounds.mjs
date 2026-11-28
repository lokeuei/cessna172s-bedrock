import fs from 'node:fs';
const base=new URL('./cessna172s/resource_packs/skyhawk/',import.meta.url);
const rate=22050; let seed=172;
const noise=()=>{seed=(Math.imul(seed,1664525)+1013904223)|0;return (seed>>>0)/2147483648-1;};
function wav(name,seconds,sample,edge=.07) {
 const n=Math.floor(rate*seconds), b=Buffer.alloc(44+n*2);
 b.write('RIFF');b.writeUInt32LE(36+n*2,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);
 b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(rate,24);b.writeUInt32LE(rate*2,28);
 b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(n*2,40);
 for(let i=0;i<n;i++){
   const t=i/rate, fade=edge===0?1:Math.max(0,Math.min(1,t/edge,(seconds-t)/edge));
   b.writeInt16LE(Math.round(Math.max(-1,Math.min(1,sample(t)*fade))*.75*32767),44+i*2);
 }
 const url=new URL(`sounds/skyhawk/${name}.wav`,base);fs.mkdirSync(new URL('.',url),{recursive:true});fs.writeFileSync(url,b);
}
const tau=2*Math.PI;
const enginePeriod=t=>.34*Math.sin(tau*80*t)+.16*Math.sin(tau*160*t)+.08*Math.sin(tau*240*t)+.06*Math.sin(tau*40*t);
wav('engine',4,enginePeriod,0);
let phase=0;
wav('engine_start',1.4,t=>{
 const rpm=24+56*Math.min(1,t/1.1);phase+=tau*rpm/rate;
 return (.6*Math.sin(phase)+.19*Math.sin(phase*2)+.1*noise())*Math.min(1,t*5);
});
// Periodic broadband wind, fixed gain and pitch; no rhythmic whooshing envelope.
const windPartials=Array.from({length:96},(_,i)=>({f:180+i*37,phase:noise()*Math.PI}));
wav('wind',2,t=>windPartials.reduce((sum,p)=>sum+Math.sin(tau*p.f*t+p.phase),0)*.028,0);
wav('stall_horn',1,t=>.55*Math.sin(tau*1500*t)+.18*Math.sin(tau*3000*t),0);
const sound_definitions={};
for(const name of ['engine','engine_start','wind','stall_horn'])sound_definitions[`skyhawk.${name}`]={category:'neutral',sounds:[{name:`sounds/skyhawk/${name}`,stream:false,is3D:false,volume:1}]};
fs.writeFileSync(new URL('sounds/sound_definitions.json',base),JSON.stringify({format_version:'1.14.0',sound_definitions},null,2)+'\n');
console.log('Generated 4 mono PCM engine/propeller and wind sound effects.');
