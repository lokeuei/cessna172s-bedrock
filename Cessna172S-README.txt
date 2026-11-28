CESSNA 172S SKYHAWK v2.8.21 - Minecraft Bedrock - 750Xi GPS

INSTALL / SHARE
Open Cessna172S-V2.8.21-ALL-IN-ONE.mcaddon. It contains BOTH the behavior
pack and resource pack, with matching dependency UUIDs and versions.
Enable both v2.8.21 - 750Xi GPS packs in the world's settings and deactivate older Cessna
packs. Fully close and reopen Minecraft if it continues to show cached UI.
Requires Minecraft Bedrock 1.26.60+. The server and server-ui modules are
provided by Minecraft; no additional downloaded add-on is required.

750Xi GPS
Board the Cessna to see the 750Xi on the right. Use Flight Toolkit > Garmin
750Xi for map zoom (1-300 m ring), COM/NAV tuning and swap, squawk and IDENT.

FLIGHT TOOLKIT
Players receive the toolkit on joining; a missing toolkit is replaced within five
seconds. Select it and right-click > Garmin 750Xi for avionics. Creative inventory includes
the aircraft spawn egg. Use the toolkit for spawning, airport operations,
aircraft reset, recovery, and toggling the G5 overlay.
W/S elevator; A/D roll; Space+A/D rudder; hotbar slots 1-9 throttle;
Shift exits. Slot 1 is idle/brakes on the ground.

G5 SCREEN OVERLAY
IAS (knots), altitude (feet), artificial horizon, heading, compass direction,
ground track, ground speed (knots), vertical speed (feet/min), and power.
The airspeed and altitude tapes scroll fixed textures. Horizon pitch scrolls
a cached image; roll selects one of 36 cached images in 10-degree steps.
This is not continuous arbitrary rotation of one texture.
20 instrument controls replace the previous 596. Telemetry updates at up to
5 Hz with a 2-second keepalive for unchanged values; physics stays at 20 Hz.
No frame-rate improvement percentage has been measured.

PILOT ATTACHMENT
Mouse orbit uses a separate follow-orbit camera with camera-relative input.
It is applied once on boarding so looking around does not reset each tick.
Corrected native seat height/forward offset, synchronized native aircraft
heading, locked forward body orientation, and compensated the rotated hip.
The bounded seated animation refreshes every four ticks and is released on
exit. Custom skins with different skeletons may need separate verification.

VERIFICATION
Observed the live overlay in Flight Test with two planes present, including
level and banked states. Verified the full cabin with the pilot inside.
Normal flight simulation restored after stationary diagnostic tests.
Automated coverage includes 420 telemetry/crop cases, flight/controls,
permission recovery, toolkit delivery, airport reset, and pack dependencies.

REMOVE OLD AVAILABLE PACKS
First deactivate the old pack in any world or Global Resources that uses it.
Go to Settings > Storage, expand Resource Packs or Behavior Packs, select
the unwanted old Cessna entry, and choose Delete. Keep the matching current
behavior/resource pair. Back up worlds before removing packs they require.

Fuel: 53 usable US gallons; 9 gal/hour at 65% power, proportional elsewhere. Fuel persists per aircraft. Park and exit, then use Refuel aircraft in the toolkit.
Night navigation lamps: red left, green right, white rear tail. Red upper tail beacon blinks day and night. Longer, steadier engine audio.

### Runway lighting and guidance (v2.8.21)
Newly built runways have flush edge lights every 8 blocks, centerline lights every 16 blocks, and lights across both ends. Existing runways must be rebuilt in a clear location to receive these lights.
The 750Xi magenta line points from the aircraft toward the saved runway start, extending to the map edge even when the runway is outside the map. It updates as you fly. Build runway or Set home chooses the destination. The line hides within 2 blocks of arrival or in a different dimension.

Flaps and stall horn (v2.8.21): Use Flight Toolkit > Flaps to select 0, 10, 20 or 30 degrees. Flaps move at 6 degrees per second and persist per aircraft. More flap increases lift and drag, lowers the minimum flying speed and reduces acceleration/climb. Retract for cruise. The horn sounds during airborne aerodynamic stalls and stops on recovery, landing or leaving the aircraft. The inboard wing flaps animate to the actual simulated angle.

Flap keys (v2.8.21): While seated, hold Space and tap W to extend one 10-degree step, or tap S to retract one step (0/10/20/30). Release W/S before the next step. Pitch is suppressed while Space is held; Space+A/D remains rudder. Toolkit flap selection remains available.

G5 and wing flaps (v2.8.21): Fuel and actual flap angle are now shown inside the G5 bottom row. Both inboard trailing-edge wing flaps hinge downward as the flaps extend and retract, matching the flight physics.
