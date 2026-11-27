# Cessna 172S for Minecraft Bedrock

A flyable Cessna 172S Skyhawk add-on with keyboard flight controls, a readable G5 screen overlay, mouse orbit, and an in-game Flight Toolkit. Current local build: **v2.8.10 — 750Xi GPS**.

**[Download the all-in-one add-on](https://github.com/lokeuei/cessna172s-bedrock/releases/latest)** · [Report an issue](https://github.com/lokeuei/cessna172s-bedrock/issues)

![Cessna aircraft model preview](docs/images/aircraft-model.png)

*Aircraft model preview from development.*

## What's included

- Cessna aircraft with a seated pilot, animated flight attitude, landing gear, engine and wind sounds, and white/blue livery with colored wing tips.
- Flight simulation with throttle, elevator, roll, rudder, lift, drag, gravity, stalls, and ground braking.
- Mouse orbit that stays where you look while the seated pilot follows the aircraft's attitude.
- G5 screen overlay showing indicated airspeed, altitude, artificial horizon, heading, compass direction, ground track, ground speed, vertical speed, and power.
- Flight Toolkit menu: spawn an aircraft, build a runway, reset an aircraft, save its home position, recover controls, and toggle the G5.
- Automatic toolkit delivery on a player's first join, with retries when their inventory is full; a Creative aircraft spawn egg is also included.
- Both behavior and resource packs, bundled together with matching dependencies.

![Earlier G5 flight screenshot](docs/images/g5-development.png)

*Earlier development gameplay screenshot showing the G5 in flight. This predates the v2.8.8 pilot attachment and orbit fixes; it is not a screenshot of the final release.*

## Install and share

1. Use **Minecraft Bedrock 1.26.60 or newer**. This add-on is not for Java Edition.
2. Open the local `dist/Cessna172S-V2.8.10-ALL-IN-ONE.mcaddon` with Minecraft. This build has not been published to Releases.
3. In your world's settings, activate **both** matching Cessna behavior and resource packs. Deactivate older Cessna versions in that world.
4. Enable cheats for the command-based airport and recovery functions. Enter the world and use the Flight Toolkit.

Minecraft supplies the `@minecraft/server` and `@minecraft/server-ui` modules. No other downloaded add-on is required. If Minecraft shows stale UI or old behavior after upgrading, fully close and reopen the game.

To share the add-on, send the single `.mcaddon` file or the release link. Each recipient imports it and enables both packs in their own world.

## Flying

Spawn a Cessna using the toolkit or the Creative spawn egg, then interact with it to board. Use a clear area with room for the wings and runway.

| Input | Action |
| --- | --- |
| W / S | Nose down / nose up |
| A / D | Roll left / right |
| Space + A / D | Rudder left / right |
| Hotbar slots 1–9 | Select throttle setting |
| Slot 1 | Idle; ground brakes |
| Mouse | Orbit the camera independently |
| Shift | Exit the aircraft |

Park the aircraft and choose **Set home** before using **Reset aircraft**. Reset uses the aircraft's saved airport start. Toolkit actions use your ridden aircraft or the nearest Cessna within 16 blocks, and reject an aircraft occupied by another pilot.

**Build runway** creates a 640 × 25 elevated runway and changes the world. The menu asks for confirmation; blocked construction can leave completed sections behind. Use a test world or a backup when trying it.

## G5 and performance

The G5 remains a screen overlay so it is readable outside the small cockpit. Airspeed and altitude tapes scroll fixed textures. Horizon pitch scrolls a cached image, while bank selects from 36 cached images at 10-degree intervals. It does not continuously rotate a single texture.

The display uses **20 instrument controls**, reduced from the earlier 596-control implementation. Telemetry refreshes at up to 5 Hz, with a two-second keepalive for unchanged values; flight physics runs at 20 Hz. The toolkit's G5 toggle lets you compare performance in your world. No frame-rate improvement percentage has been measured.

## Updating and troubleshooting

### Garmin 750Xi overlay

The right-hand 750Xi overlay has a north-up GPS terrain map, COM/NAV radio strip, and XPDR strip. The cyan aircraft stays in the center and turns with heading; the white ring marks the selected radius in meters (one Minecraft block = one meter). Terrain comes from the highest blocks in the actual loaded world. Colors distinguish water, sand, snow, trees, grass, dirt, lava, and stone/buildings; dark cells indicate unavailable terrain. This is a coarse 17 × 17 sampled map, refreshed in bounded sweeps (about 0.6 seconds), rather than Minecraft's native map-item renderer.

Use **Flight Toolkit → Garmin 750Xi: Map / Radios / XPDR** to zoom in/out by one meter, set any ring radius from **1–30 m**, tune COM/NAV standby frequencies, swap active/standby, enter a four-digit octal squawk, or activate IDENT for 18 seconds. Close the menu to resume the flight view. These actions use Bedrock forms; the HUD has no directly clickable touchscreen. G5 visibility is independent of the 750Xi.

Radio and range settings are saved per aircraft. Both radios initially display **123.00 active / 122.75 standby** as requested. Those initial NAV values are fictional; subsequent NAV tuning enforces 108.00–117.95 MHz in 50 kHz steps. COM tuning uses 118.000–136.975 MHz in 25 kHz steps. Frequencies and XPDR are simulated instrument state and do not transmit radio or ATC traffic. The compact overlay, decimal frequencies, terrain/runway colors, toolkit restoration, zoom controls, and COM entry form were checked in-game at 2560 × 1440. Other GUI resolutions and multiplayer performance still need verification.

- **Missing dependencies:** import the all-in-one file and activate its matching behavior/resource pair. Remove older active Cessna versions before testing.
- **Blank G5 or old version text:** check that the current resource pack is active and restart Minecraft to clear cached resources. Check the Content Log if it persists.
- **Camera or movement stuck:** use **Recover controls** in the toolkit. Normal dismount also restores camera and movement permissions.
- **Remove old available packs:** deactivate them in worlds and Global Resources, then open **Settings → Storage → Resource Packs / Behavior Packs**, select the old entry, and delete it. Back up worlds that depend on those packs first.
- **Custom skins or other add-ons:** the pilot pose and player behavior override can conflict with other player modifications. Custom skeletons need separate testing.

This is a game add-on with simplified flight and instrument behavior, not a real-world flight trainer. Minecraft, Cessna, and Garmin names refer to their respective owners; this is an unofficial project.

## Source and development

| Path | Contents |
| --- | --- |
| `cessna172s/behavior_packs/skyhawk` | Flight scripts, entities, toolkit, camera preset, functions |
| `cessna172s/resource_packs/skyhawk` | Aircraft geometry, textures, animations, G5 UI, audio |
| `check-*.mjs` | Flight, telemetry, toolkit, and airport regression checks |
| `generate-g5-assets.mjs` | Cached G5 texture generator |
| `generate-plane-sounds.mjs` | Procedural aircraft audio generator |
| `scripts/package.ps1` | Builds the two packs and the combined `.mcaddon` |

Use Node.js 22+ and PowerShell 7+:

```powershell
npm ci
npm test
npm run package
```

The authored pack files are the source of truth. Packaging does not regenerate or replace the verified UI, geometry, or pilot animations. Optional asset regeneration: `npm run assets:g5` and `npm run assets:audio`.

v2.8.8 was checked in-game with the full G5 and two aircraft present; horizontal and vertical mouse orbit were confirmed after removing the rider yaw clamp. Automated checks cover 24 flight/camera/control scenarios and 420 telemetry/crop cases, plus toolkit delivery and airport reset. These checks do not replace in-game rendering and multiplayer testing.

## v2.8.8 changes

- Restored mouse orbit without per-tick camera resets or a horizontal rider rotation clamp.
- Kept the pilot aligned with the aircraft through the seated animation and hip compensation.
- Bundled the working G5 overlay, toolkit, Creative spawn egg, and both dependency-matched packs in one download.

## Fuel, lights and engine audio (v2.8.8)

The G5 now shows usable fuel remaining out of 53 US gallons, and the bezel version stamp reads v2.8.8. Fuel is saved per aircraft and burns in real simulation time: 9 gal/hour at 65% power, proportional to power at other settings. Empty tanks stop thrust. Exit and park the aircraft, then use **Refuel aircraft (53 gal)** in the toolkit. Existing aircraft receive a full tank on first use after upgrading.

Full-bright navigation lamps switch on from sunset to sunrise: red left wing, green right wing, and a white rear-facing tail lamp. The red beacon on the upper leading part of the vertical tail flashes for 0.25 seconds every 1.2 seconds, day and night, including while parked. These are visible lamps rather than terrain illumination.

Engine audio uses a longer steady sample, reduced rhythmic modulation, and matched fade overlap rather than repeated short bursts. RPM pitch depends only on the throttle detent. New lights and audio still need client visual/listening verification.

### v2.8.8 lighting correction

Navigation lights use dedicated red, green and white emissive textures. The white light is on the upper rear edge of the vertical tail, with only its aft-facing lens exposed. Left/right refer to the pilot facing forward. The upper-front red tail beacon continues blinking day and night.

### v2.8.8 corrections

Swapped both wingtip lamp colors and painted wingtip UV islands at user request. Fuel sits to the right of the G5. Engine and wind use retained native sound loops on Script API 2.11.0 (Bedrock 1.26.60+), with no periodic script restarts. Engine pitch/volume update in place only when power changes; wind has fixed pitch and no volume pulse.

### 750Xi display corrections (v2.8.10)

The 750Xi now fits within the G5 height. COM and NAV use separate bordered active/standby boxes, with green active frequencies, cyan COM standby, and white NAV standby. Numeric fields preserve decimal places and squawk leading zeroes. Terrain separates pavement, runway markings, water and land; liquid above the solid heightmap is included. Heading follows the simulated forward vector on the north-up map. Missing toolkits are automatically replaced within five seconds, including for players who received one in an earlier version. Select the toolkit and right-click, then choose Garmin 750Xi to open map/radio/transponder controls.
