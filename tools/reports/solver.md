# Solver report

Made by `npx vite-node tools/solve-all.ts`. Every answer shown was replayed with the real rules. "None found" and "no shortcut found" mean only that a short random search did not come across one. "Tight" means some order cannot slip a quarter of a second.

| Level | Written gold | Cheapest gold found | Cheapest pass found | Notes |
|---|---|---|---|---|
| checkin-1 | 2 ladder; 10 orders | no cheaper than written | 2 ladder; 2 orders | 13405 playthroughs |
| checkin-2 | 5 umbrella; 10 orders | no cheaper than written | 4 umbrella; 8 orders | 81667 playthroughs |
| checkin-3 | 2 ladder; 4 orders | no cheaper than written | ladder; 1 orders | 22879 playthroughs |
| checkin-4 | 2 ladder; 8 orders | no cheaper than written | 2 ladder; 2 orders | 50891 playthroughs |
| checkin-5 | 2 ladder; 8 orders | no cheaper than written | 2 ladder; 2 orders | 20843 playthroughs |
| checkin-rescue | 3 ladder; 6 orders | no cheaper than written | ladder; 1 orders | 36634 playthroughs |
| belts-1 | 2 spring; 4 orders | no cheaper than written | spring; 1 orders | 17551 playthroughs |
| belts-2 | ladder, spring; 4 orders | no cheaper than written | spring; 1 orders | 58760 playthroughs |
| belts-3 | cactus, ladder; 4 orders | no cheaper than written | cactus; 1 orders | 38312 playthroughs |
| belts-4 | ladder, spring; 4 orders | no cheaper than written | ladder, spring; 2 orders | 32840 playthroughs |
| belts-5 | cactus, ladder, spring; 8 orders | no cheaper than written | cactus, ladder, spring; 5 orders (tight) | 23295 playthroughs |
| belts-6 | ladder, 2 spring; 6 orders | no cheaper than written | 2 spring; 2 orders | 18277 playthroughs |
| belts-rescue | cactus, ladder, spring; 10 orders | no cheaper than written | cactus, ladder, spring; 6 orders | 13673 playthroughs |
| dutyfree-1 | magnet; 4 orders | no cheaper than written | magnet; 3 orders | 5142 playthroughs |
| dutyfree-2 | magnet; 5 orders | no cheaper than written | magnet; 4 orders | 2623 playthroughs |
| dutyfree-3 | magnet; 8 orders | no cheaper than written | magnet; 5 orders | 2482 playthroughs |
| dutyfree-4 | clock, magnet; 4 orders | no cheaper than written | clock, magnet; 3 orders | 9272 playthroughs |
| dutyfree-5 | clock, 2 ladder; 10 orders | no cheaper than written | clock, 2 ladder; 7 orders | 28528 playthroughs |
| dutyfree-6 | clock, ladder, magnet; 7 orders | no cheaper than written | clock, ladder, magnet; 6 orders | 11559 playthroughs |
| dutyfree-rescue | cactus, clock, ladder, magnet; 10 orders | no cheaper than written | cactus, ladder, magnet; 7 orders | 6938 playthroughs |
| wetfloor-1 | 2 duck; 10 orders | no cheaper than written | duck; 8 orders | 16501 playthroughs |
| wetfloor-2 | duck, ladder; 4 orders | no cheaper than written | ladder; 1 orders | 15608 playthroughs |
| wetfloor-3 | duck, ladder; 4 orders | no cheaper than written | ladder; 1 orders | 40017 playthroughs |
| wetfloor-4 | 4 duck; 8 orders | no cheaper than written | 3 duck; 5 orders | 16240 playthroughs |
| wetfloor-5 | duck, spring; 6 orders | no cheaper than written | duck, spring; 2 orders | 27754 playthroughs |
| wetfloor-6 | duck, ladder; 5 orders | no cheaper than written | ladder; 1 orders | 10881 playthroughs |
| wetfloor-rescue | 2 duck, 2 spring; 8 orders | no cheaper than written | duck, 2 spring; 2 orders | 8848 playthroughs |
| rooftop-1 | 2 balloons, 2 ladder; 6 orders | no cheaper than written | balloons, 2 ladder; 4 orders | 7406 playthroughs |
| rooftop-2 | cactus, spring, umbrella; 6 orders | no cheaper than written | cactus, spring, umbrella; 5 orders | 11077 playthroughs |
| rooftop-3 | balloons, fan, ladder; 5 orders | no cheaper than written | ladder; 1 orders | 11364 playthroughs |
| rooftop-4 | 6 balloons, fan; 14 orders | 6 balloons, fan; 13 orders (tight) | 5 balloons, fan; 11 orders (tight) | gold with 1 fewer orders; 9533 playthroughs |
| rooftop-5 | fan, spring, umbrella; 6 orders | no cheaper than written | fan, spring, umbrella; 3 orders | 15228 playthroughs |
| rooftop-rescue | cactus, ladder, spring, umbrella; 14 orders | cactus, ladder, spring, umbrella; 12 orders (tight) | cactus, ladder, spring, umbrella; 8 orders (tight) | gold with 2 fewer orders; 13033 playthroughs |
| hold-1 | ladder; 2 orders | no cheaper than written | ladder; 1 orders | 1780 playthroughs |
| hold-2 | spring, umbrella; 8 orders | no cheaper than written | spring; 1 orders | 3444 playthroughs |
| hold-3 | clock; 4 orders | no cheaper than written | clock; 3 orders | 2094 playthroughs |
| hold-4 | cactus, magnet; 6 orders | no cheaper than written | cactus, magnet; 6 orders (tight) | 2627 playthroughs |
| hold-5 | balloons, duck, fan, ladder, spring; 9 orders | no cheaper than written | ladder, spring; 2 orders | 1206 playthroughs |
| hold-rescue | clock, spring; 12 orders | no cheaper than written | clock, spring; 4 orders | 1576 playthroughs |
