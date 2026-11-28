import { world, system, InputButton, ButtonState, InputPermissionCategory } from '@minecraft/server';
import './runway.js';
import {registerFlightToolkit} from './toolkit.js';
import { createFlightState, stepFlight, wrap } from './flight.js';
import { synchronizeMotion, applyFlightMotion } from './motion.js';
import {ensureAirportHome,registerAirportControls} from './airport.js';
import {startFlightDisplay,stopFlightDisplay,flightDisplayText} from './display.js';
import {avionicsText} from './gtn750.js';
const TYPE='skyhawk:cessna172s', OWNED='skyhawk:flight_camera';
const states=new Map();
const parked=new Set();
let ticks=0;
const pressed=(player,key)=>player.inputInfo.getButtonState(key)===ButtonState.Pressed;
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const SEAT_PERMISSIONS=[
  [InputPermissionCategory.LateralMovement,'skyhawk:restore_lateral'],
  [InputPermissionCategory.Jump,'skyhawk:restore_jump']
];
function lockSeatInputs(player) {
  // Raw inputInfo remains readable with native movement disabled. This stops
  // walking/jumping from competing with the vehicle's seat and animation.
  for(const [category,key] of SEAT_PERMISSIONS) {
    if(player.getDynamicProperty(key)===undefined)
      player.setDynamicProperty(key,player.inputPermissions.isPermissionCategoryEnabled(category));
    player.inputPermissions.setPermissionCategory(category,false);
  }
}
function restoreSeatInputs(player) {
  for(const [category,key] of SEAT_PERMISSIONS) {
    const previous=player.getDynamicProperty(key);
    if(typeof previous==='boolean') {
      player.inputPermissions.setPermissionCategory(category,previous);
      player.setDynamicProperty(key,undefined);
    }
  }
}

function restoreCamera(player) {
  stopFlightDisplay(player);
  if(player.getProperty('skyhawk:seated')){player.setProperty('skyhawk:seated',false);player.triggerEvent('skyhawk:seat_off');}
  // Permission recovery is independent of camera ownership, including after a
  // reload or a partially completed boarding/cleanup operation.
  restoreSeatInputs(player);
  if(!player?.getDynamicProperty(OWNED)) return;
  try {player.camera.clear(); player.onScreenDisplay.setActionBar('');player.onScreenDisplay.setTitle('');stopFlightSounds(player);}
  finally {player.setDynamicProperty(OWNED,undefined);}
}
function stopFlightSounds(player) {
  // The command works on Script API 2.0; newer stopSound APIs are not required.
  for(const id of ['skyhawk.engine_start','skyhawk.engine','skyhawk.wind','skyhawk.stall_horn']) {
    try {player.runCommand('stopsound @s '+id);} catch {}
  }
}
function releasePilot(s) {
  stopSoundHandles(s);
  if(!s?.pilotId) return;
  const player=world.getAllPlayers().find(p=>p.id===s.pilotId);
  if(player) restoreCamera(player);
  s.pilotId=undefined;
}
function board(plane,player,s) {
  ensureAirportHome(plane);
  releasePilot(s); s.pilotId=player.id;
  player.setDynamicProperty(OWNED,true);
  lockSeatInputs(player);
  startFlightDisplay(player);
  // Establish an elevated rear view. Subsequent look input only orbits.
  player.setRotation({x:18,y:s.yaw});
  // Camera look is independent of the locked rider body. Apply once on boarding;
  // the client handles mouse orbit and follows the interpolated vehicle.
  player.camera.setCamera('skyhawk:flight_orbit',{rotation:{x:18,y:s.yaw}});
  player.setProperty('skyhawk:seated',true);
  player.triggerEvent('skyhawk:seat_on');
  plane.triggerEvent('skyhawk:board');
  s.physicsActive=true;
  player.sendMessage('§bC172S v2.8.21 · 750Xi GPS§r | W nose down / S nose up | A left / D right | Space+A/D rudder | 1–9 throttle | mouse orbit | Space+W flaps down / Space+S flaps up | Shift exit.');
  s.flapKey=0;
  s.engineSoundAt=0; s.windSoundAt=0; s.engineRunning=false;
}
function stopSoundHandles(s) {
  if(!s)return;
  for(const key of ['engineHandle','windHandle','stallHandle']) {
    try{s[key]?.stop();}catch{}
    s[key]=undefined;
  }
  s.enginePower=undefined;s.windVolume=undefined;
}
function sounds(plane,pilot,s) {
  // Pilot audio is non-positional and retained as native loops. No timed restarts.
  if(!pilot){stopSoundHandles(s);return;}
  if(s.stall&&!s.onGround){
    if(!s.stallHandle)s.stallHandle=pilot.playSound('skyhawk.stall_horn',{volume:.8,pitch:1,loopCount:-1});
  }else if(s.stallHandle){s.stallHandle.stop();s.stallHandle=undefined;}
  const power=s.throttle;
  if(power>.02) {
    const pitch=.8+power*.4,volume=.3+power*.5;
    if(!s.engineHandle) {
      s.engineHandle=pilot.playSound('skyhawk.engine',{volume,pitch,loopCount:-1});
      s.enginePower=power;
    } else if(s.enginePower!==power) {
      s.engineHandle.setPitch(pitch);s.engineHandle.setVolume(volume);s.enginePower=power;
    }
  } else if(s.engineHandle) {
    s.engineHandle.stop();s.engineHandle=undefined;s.enginePower=undefined;
  }
  const windVolume=clamp((s.airspeed-12)/65,0,.25);
  if(windVolume>0) {
    if(!s.windHandle)s.windHandle=pilot.playSound('skyhawk.wind',{volume:windVolume,pitch:1,loopCount:-1});
    else if(Math.abs(windVolume-(s.windVolume??0))>.01)s.windHandle.setVolume(windVolume);
    s.windVolume=windVolume;
  } else if(s.windHandle){s.windHandle.stop();s.windHandle=undefined;s.windVolume=undefined;}
}
system.runInterval(()=>{
  ticks++;
  const seen=new Set(), pilots=new Set();
  for(const dim of ['overworld','nether','the_end']) {
    const dimension=world.getDimension(dim);
    for(const plane of dimension.getEntities({type:TYPE})) {
      seen.add(plane.id);
      try {
        const pilot=plane.getComponent('minecraft:rideable')?.getRiders().find(p=>p.typeId==='minecraft:player');
        let s=states.get(plane.id);
        if(!s && !pilot) {
          if(!parked.has(plane.id)){plane.triggerEvent('skyhawk:park');parked.add(plane.id);}
          continue;
        }
        parked.delete(plane.id);
        if(!s) {
          const v=plane.getVelocity();
          s=createFlightState(plane.getDynamicProperty('skyhawk:attitude_ready') ? plane.getProperty('skyhawk:yaw') : plane.getRotation().y,{x:v.x*20,y:v.y*20,z:v.z*20});
          if(plane.getDynamicProperty('skyhawk:attitude_ready')){
            s.pitch=plane.getProperty('skyhawk:pitch');s.bank=plane.getProperty('skyhawk:bank');
          }
          s.fuelGallons=clamp(plane.getDynamicProperty('skyhawk:fuel_gallons')??53,0,53);
          s.takeoffY=plane.location.y; states.set(plane.id,s);
        }
        if(pilot) {
          pilots.add(pilot.id);
          if(s.pilotId!==pilot.id) board(plane,pilot,s);
        } else if(s.pilotId) {releasePilot(s);}
        const onGround=plane.isOnGround;
        synchronizeMotion(s,plane.getVelocity(),onGround);
        let controls={pitch:0,roll:0,rudder:0,throttle:0,brake:false};
        if(pilot) {
          const input=pilot.inputInfo.getMovementVector(), rudderMode=pressed(pilot,InputButton.Jump);
          const flapKey=rudderMode?(input.y>.5?1:input.y<-.5?-1:0):0;
          if(flapKey&&flapKey!==s.flapKey){
            const target=clamp(Math.round((plane.getDynamicProperty('skyhawk:flap_target')??0)/10)*10+flapKey*10,0,30);
            plane.setDynamicProperty('skyhawk:flap_target',target);
            pilot.sendMessage('§bFlaps '+target+'°');
          }
          s.flapKey=flapKey;
          controls={pitch:rudderMode?0:-input.y,roll:rudderMode?0:-input.x,
            rudder:rudderMode?-input.x:0,throttle:pilot.selectedSlotIndex/8,
            brake:onGround&&pilot.selectedSlotIndex===0};
        }
        // Refueling is available only parked and unoccupied, so the stored tank is authoritative.
        s.fuelGallons=clamp(plane.getDynamicProperty('skyhawk:fuel_gallons')??s.fuelGallons,0,53);
        controls.flaps=clamp(plane.getDynamicProperty('skyhawk:flap_target')??0,0,30);
        s.flaps=clamp(plane.getDynamicProperty('skyhawk:flaps')??s.flaps,0,30);
        stepFlight(s,controls,{onGround,altitude:plane.location.y-s.takeoffY});
        plane.setDynamicProperty('skyhawk:flaps',s.flaps);
        plane.setDynamicProperty('skyhawk:fuel_gallons',s.fuelGallons);
        if(!pilot&&onGround&&s.airspeed<.5) {
          plane.triggerEvent('skyhawk:park');parked.add(plane.id);states.delete(plane.id);continue;
        }
        // Continue simulating engine-off glide after dismount until landing.
        if(!s.physicsActive){plane.triggerEvent('skyhawk:board');s.physicsActive=true;}
        plane.setDynamicProperty('skyhawk:attitude_ready',true);
        s.published??={};
        for(const [key,value] of [['yaw',Math.round(wrap(s.yaw))],['pitch',Math.round(s.pitch)],['bank',Math.round(s.bank)],['power',Math.round(s.throttle*100)],['flaps',Math.round(s.flaps)]]) {
          if(s.published[key]!==value){plane.setProperty('skyhawk:'+key,value);if(key==='yaw')plane.setRotation({x:0,y:value});s.published[key]=value;}
        }
        applyFlightMotion(plane,s,onGround);
        sounds(plane,pilot,s);
        if(pilot) {
          for(const [key,value] of [['pitch',s.pitch],['bank',s.bank],['yaw',wrap(s.yaw)]]) {
            const prop='skyhawk:pilot_'+key,rounded=Math.round(value);
            if(pilot.getProperty(prop)!==rounded)pilot.setProperty(prop,rounded);
          }
          if(ticks%4===0) {
            // Refresh a bounded controller so loading/rejoining cannot leave a stale skin pose.
            pilot.playAnimation('animation.skyhawk.pilot_seated_v284',{controller:'skyhawk_pilot_pose',blendOutTime:0,stopExpression:"!q.property('skyhawk:seated')"});
            const hidden=pilot.getDynamicProperty('skyhawk:g5_hidden')===true;
            // Keep the original 77-character G5 protocol intact for both panels.
            const payload=(hidden?'G5OFF'+ ' '.repeat(72):flightDisplayText(s,plane.location))+avionicsText(plane,system.currentTick,s);
            // Refresh unchanged snapshots only to keep their three-second lifetime alive.
            if(payload!==s.lastHud||ticks-(s.lastHudTick??-100)>=40){
              if(hidden)stopFlightDisplay(pilot);else startFlightDisplay(pilot);
              pilot.onScreenDisplay.setActionBar(payload);
              s.lastHud=payload;s.lastHudTick=ticks;
            }
          }
        }
      } catch(error) {
        try {releasePilot(states.get(plane.id));} catch {}
        if(ticks%100===0) console.warn('[C172S flight] '+error);
      }
    }
  }
  for(const [id,s] of states) if(!seen.has(id)) {try {releasePilot(s);} catch{} states.delete(id);}
  for(const id of parked)if(!seen.has(id))parked.delete(id);
  // Recover cameras on exit, death, removal, dimension change and world reload.
  for(const player of world.getAllPlayers()) if(!pilots.has(player.id)) {
    try {restoreCamera(player);} catch {}
  }
},1);
console.log('[C172S v2] Aerodynamics, orbit camera and sound controller loaded.');
function clearAircraftState(plane){
  releasePilot(states.get(plane.id));states.delete(plane.id);parked.delete(plane.id);
}
registerAirportControls(clearAircraftState);
registerFlightToolkit(clearAircraftState,player=>{
  const plane=player.getComponent('minecraft:riding')?.entityRidingOn;
  if(plane?.typeId===TYPE){plane.getComponent('minecraft:rideable').ejectRider(player);clearAircraftState(plane);}
  restoreCamera(player);
});
