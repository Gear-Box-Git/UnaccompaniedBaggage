# Solver report

Made by `npx vite-node tools/solve-all.ts`. Every answer shown was replayed with the real rules. "None found" and "no shortcut found" mean only that a short random search did not come across one. "Tight" means some order cannot slip a quarter of a second.

| Level | Written gold | Cheapest gold found | Cheapest pass found | Notes |
|---|---|---|---|---|
| checkin-1 | 2 ladder; 4 orders | no cheaper than written | ladder; 1 orders | 28303 playthroughs |
| checkin-2 | 2 ladder, 2 umbrella; 8 orders | 2 ladder; 4 orders | ladder; 1 orders | **gold with fewer items, not needed: 2 umbrella**; gold with 4 fewer orders; gold found with one fewer on the shelf: umbrella; 152178 playthroughs |
| checkin-3 | 2 ladder; 4 orders | no cheaper than written | ladder; 1 orders | 27967 playthroughs |
| checkin-4 | 2 ladder; 8 orders | no cheaper than written | 2 ladder; 2 orders | 51899 playthroughs |
| checkin-5 | 2 ladder, umbrella; 10 orders | no cheaper than written | 2 ladder; 2 orders | 46049 playthroughs |
| checkin-rescue | 3 ladder; 6 orders | no cheaper than written | ladder; 1 orders | 37426 playthroughs |
| belts-1 | 2 spring; 4 orders | no cheaper than written | spring; 1 orders | 32935 playthroughs |
| belts-2 | ladder, spring; 4 orders | no cheaper than written | spring; 1 orders | 59168 playthroughs |
| belts-3 | cactus, ladder; 4 orders | no cheaper than written | cactus; 1 orders | 44720 playthroughs |
| belts-4 | ladder, spring; 4 orders | no cheaper than written | ladder, spring; 2 orders | 35720 playthroughs |
| belts-5 | cactus, ladder, spring; 8 orders | no cheaper than written | cactus, spring; 2 orders | 22839 playthroughs |
| belts-6 | ladder, 2 spring; 6 orders | no cheaper than written | 2 spring; 2 orders | 19261 playthroughs |
| belts-rescue | cactus, ladder, spring; 10 orders | no cheaper than written | cactus, ladder, spring; 6 orders | 14921 playthroughs |
| dutyfree-1 | magnet; 2 orders | no cheaper than written | magnet; 1 orders | 6916 playthroughs |
| dutyfree-2 | magnet; 2 orders | no cheaper than written | magnet; 1 orders | 6964 playthroughs |
| dutyfree-3 | magnet; 6 orders | no cheaper than written | magnet; 4 orders | 17672 playthroughs |
| dutyfree-4 | clock, magnet; 6 orders | clock, magnet; 4 orders (tight) | magnet; 1 orders (tight) | gold with 2 fewer orders; 10978 playthroughs |
| dutyfree-5 | clock, 2 ladder; 10 orders | no cheaper than written | 2 ladder; 2 orders | 26560 playthroughs |
| dutyfree-6 | clock, ladder, magnet; 11 orders | no cheaper than written | ladder; 1 orders | 36930 playthroughs |
| dutyfree-rescue | cactus, clock, ladder, magnet; 10 orders | no cheaper than written | cactus, ladder, magnet; 7 orders | 24530 playthroughs |
| wetfloor-1 | duck; 4 orders | no cheaper than written | duck; 3 orders | 24678 playthroughs |
| wetfloor-2 | duck, ladder; 6 orders | duck, ladder; 4 orders | ladder; 1 orders | gold with 2 fewer orders; 20170 playthroughs |
| wetfloor-3 | duck, ladder; 4 orders | no cheaper than written | ladder; 1 orders | 34593 playthroughs |
| wetfloor-4 | 4 duck; 12 orders | 4 duck; 8 orders | 2 duck; 4 orders | gold with 4 fewer orders; 16896 playthroughs |
| wetfloor-5 | duck, spring; 6 orders | no cheaper than written | duck, spring; 2 orders | 28402 playthroughs |
| wetfloor-6 | duck, ladder; 5 orders | no cheaper than written | ladder; 1 orders | 11697 playthroughs |
| wetfloor-rescue | 2 duck, 2 spring; 8 orders | no cheaper than written | duck, 2 spring; 2 orders | 12136 playthroughs |
| rooftop-1 | balloons, ladder; 3 orders | no cheaper than written | ladder; 1 orders | 12295 playthroughs |
| rooftop-2 | spring, 4 umbrella; 10 orders | spring, 3 umbrella; 6 orders (tight) | spring, umbrella; 2 orders (tight) | **gold with fewer items, not needed: umbrella**; gold with 4 fewer orders; 109506 playthroughs |
| rooftop-3 | balloons, fan, ladder; 5 orders | no cheaper than written | ladder; 1 orders | 13524 playthroughs |
| rooftop-4 | cactus, ladder, umbrella; 6 orders | no cheaper than written | ladder; 1 orders | 18685 playthroughs |
| rooftop-5 | fan, spring, 2 umbrella; 6 orders | no cheaper than written | fan, spring, umbrella; 3 orders | 15038 playthroughs |
| rooftop-rescue | cactus, ladder, spring, umbrella; 12 orders | cactus, ladder, spring, umbrella; 10 orders (tight) | cactus, ladder, spring, umbrella; 6 orders (tight) | gold with 2 fewer orders; 16559 playthroughs |
| hold-1 | ladder; 2 orders | no cheaper than written | ladder; 1 orders | 9556 playthroughs |
| hold-2 | spring, umbrella; 8 orders | spring; 4 orders | spring; 1 orders | **gold with fewer items, not needed: umbrella**; gold with 4 fewer orders; 12636 playthroughs |
| hold-3 | clock; 4 orders | no cheaper than written | clock; 3 orders | 8526 playthroughs |
| hold-4 | cactus, magnet; 4 orders | no cheaper than written | cactus; 2 orders | 14145 playthroughs |
| hold-5 | balloons, duck, fan, ladder, spring; 9 orders | no cheaper than written | ladder, spring; 2 orders | 4350 playthroughs |
| hold-rescue | clock, spring; 12 orders | no cheaper than written | clock, spring; 4 orders | 6496 playthroughs |
