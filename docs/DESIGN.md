# Design

The rules live in `src/sim/sim.ts`, every number in `src/sim/tuning.ts`. This page is the plain-language version. If they disagree, the code is right and this page needs fixing.

## Bags
1 unit = a bag's width. Regular: 1.2 units a second. Little one: same, but jogs after the nearest walking bag that isn't little (within 6 units), fits vents. Briefcase: 1.6x, metal. Trunk: 0.6x, heavy, two items that both come out together.
Closed bags walk, turn at walls, blocks and kerbs, walk off ledges, and pass through each other. Falling more than 3 units, or into water, sends them to Lost Property.
An open bag stays put, even on belts and slopes, unless his item moves him. Flicking never changes the way he walks afterwards. Flicking an open bag re-aims him.

## Items
- **Ladder.** Works out what is in front of the owner within 1.6 units: bridges a gap of up to 4 with floor at the same height beyond; or climbs a wall up to 4 high; or goes down a drop of up to 4. Used both ways by everyone else. Otherwise it flops.
- **Umbrella.** Open in the air: slow fall, any drop is safe. Any wind moves him, in the air or on the ground.
- **Spring.** Throws anyone whose middle reaches it 5 along and 3 up, the way it was flicked (Trunks 2 and 1). Also catches bags falling on to it, from any height. Low ceilings bonk.
- **Fan.** Pushes floating things (umbrellas, balloons, ducks) within 6 units, in a band from just below him to 3 units up, at 1.8 units a second. Walls block it. Never pushes its own owner.
- **Duck.** Opened within 1.6 units of water he hops in; opened while falling into water he lands afloat. Paddles the way he was flicked. At a bank he waits 3 seconds for one friend, or leaves as soon as one is aboard. The friend gets off by himself, but never on to a floor that is under water or will be within 5 seconds; the owner steps ashore when closed at a bank. Trunks fill a duck.
- **Balloons.** Rise at 1.2 a second (Trunk 0.6) until closed. Need 2 units of headroom.
- **Cactus.** Walkers turn round 0.7 units away, on both sides. Pops balloons and umbrellas within 1 unit.
- **Magnet.** In front, within 6 units: rolls trolleys to him, holds metal gates open, drags Briefcases.
- **Alarm clock.** Every opening freezes closed bags within 4 units for 5 seconds (not the owner), and wakes dogs within 8.
All forces add up.

## World
Belts (0.6 u/s slow, 1.8 fast) carry closed bags and blocks. Kerbs turn bags unless there is something to step on to (ladder, duck, trolley). Trolleys and crates are walls to bags from the side, floors from above, and fall into pits; wind blows past them. A ladder comes down if its owner is moved off his spot. Metal doors never shut on anybody. The dog trots to the nearest bag on its own floor, carries him to its basket, and he slides out of the hatch again with his item. Gusts blow floating things on a visible schedule. When the plane banks, walkers speed up downhill and slow uphill, crates and trolleys slide, bags in the air under umbrellas or balloons drift. Ducks stay level with their water.

## Level rules
33 levels (5, 6, 6, 6, 5, 5) plus one rescue level per area. 5-14 bags, all but 1-3 needed. The clock is about twice a clean gold run. Every written answer must survive any single order being a quarter-second late. Gold should need an idea, not just speed.
