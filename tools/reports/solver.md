# Solver report

Made by `npx vite-node tools/solve-all.ts`. Every answer shown was replayed with the real rules. "None found" and "no shortcut found" mean only that a short random search did not come across one. "Tight" means some order cannot slip a quarter of a second.

| Level | Written gold | Cheapest gold found | Cheapest pass found | Notes |
|---|---|---|---|---|
| checkin-1 | 2 ladder; 10 orders | no cheaper than written | 2 ladder; 2 orders | 13405 playthroughs |
| checkin-2 | 5 umbrella; 20 orders | no cheaper than written | 4 umbrella; 16 orders | 102252 playthroughs |
| checkin-3 | 2 ladder; 4 orders | no cheaper than written | ladder; 1 orders | 22879 playthroughs |
| checkin-4 | 2 ladder; 8 orders | no cheaper than written | 2 ladder; 2 orders | 50891 playthroughs |
| checkin-5 | 2 ladder, umbrella; 10 orders | no cheaper than written | 2 ladder; 2 orders | 27569 playthroughs |
| checkin-rescue | 3 ladder; 6 orders | no cheaper than written | ladder; 1 orders | 36634 playthroughs |
| belts-1 | 2 spring; 4 orders | no cheaper than written | spring; 1 orders | 17551 playthroughs |
| belts-2 | ladder, spring; 4 orders | no cheaper than written | spring; 1 orders | 58760 playthroughs |
| belts-3 | cactus, ladder; 4 orders | no cheaper than written | cactus; 1 orders | 38312 playthroughs |
| belts-4 | ladder, spring; 4 orders | no cheaper than written | ladder, spring; 2 orders | 32840 playthroughs |
| belts-5 | cactus, ladder, spring; 8 orders | no cheaper than written | cactus, ladder, spring; 5 orders (tight) | 23295 playthroughs |
| belts-6 | ladder, 2 spring; 6 orders | no cheaper than written | 2 spring; 2 orders | 18277 playthroughs |
| belts-rescue | cactus, ladder, spring; 10 orders | no cheaper than written | cactus, ladder, spring; 6 orders | 13673 playthroughs |
| dutyfree-1 | magnet; 4 orders | no cheaper than written | magnet; 3 orders | 5958 playthroughs |
| dutyfree-2 | magnet; 5 orders | no cheaper than written | magnet; 4 orders | 2623 playthroughs |
| dutyfree-3 | magnet; 8 orders | no cheaper than written | magnet; 5 orders | 2482 playthroughs |
| dutyfree-4 | clock, magnet; 6 orders | clock, magnet; 4 orders (tight) | magnet; 4 orders (tight) | gold with 2 fewer orders; 9250 playthroughs |
| dutyfree-5 | clock, 2 ladder; 10 orders | no cheaper than written | 2 ladder; 2 orders | 35032 playthroughs |
| dutyfree-6 | clock, ladder, magnet; 8 orders | clock, ladder, magnet; 7 orders | clock, ladder, magnet; 6 orders | gold with 1 fewer orders; 12927 playthroughs |
| dutyfree-rescue | cactus, clock, ladder, magnet; 10 orders | no cheaper than written | cactus, ladder, magnet; 7 orders | 6938 playthroughs |
| wetfloor-1 | 2 duck; 10 orders | no cheaper than written | duck; 8 orders | 16501 playthroughs |
| wetfloor-2 | duck, ladder; 4 orders | no cheaper than written | ladder; 1 orders | 15608 playthroughs |
| wetfloor-3 | duck, ladder; 4 orders | no cheaper than written | ladder; 1 orders | 40017 playthroughs |
| wetfloor-4 | 4 duck; 8 orders | no cheaper than written | 3 duck; 5 orders | 16240 playthroughs |
| wetfloor-5 | duck, spring; 6 orders | no cheaper than written | duck, spring; 2 orders | 27754 playthroughs |
| wetfloor-6 | duck, ladder; 5 orders | no cheaper than written | ladder; 1 orders | 10881 playthroughs |
| wetfloor-rescue | 2 duck, 2 spring; 8 orders | no cheaper than written | duck, 2 spring; 2 orders | 8848 playthroughs |
| rooftop-1 | balloons, ladder; 3 orders | no cheaper than written | ladder; 1 orders | 10447 playthroughs |
| rooftop-2 | cactus, ladder, umbrella; 6 orders | no cheaper than written | ladder; 1 orders | 16525 playthroughs |
| rooftop-3 | balloons, fan, ladder; 5 orders | no cheaper than written | ladder; 1 orders | 11364 playthroughs |
| rooftop-4 | 6 balloons, fan; 13 orders | no cheaper than written | 5 balloons, fan; 11 orders | 9915 playthroughs |
| rooftop-5 | fan, spring, umbrella; 6 orders | no cheaper than written | fan, spring, umbrella; 3 orders | 15228 playthroughs |
| rooftop-rescue | cactus, ladder, spring, umbrella; 14 orders | cactus, ladder, spring, umbrella; 12 orders (tight) | cactus, ladder, spring, umbrella; 8 orders (tight) | gold with 2 fewer orders; 14377 playthroughs |
| hold-1 | ladder; 2 orders | no cheaper than written | ladder; 1 orders | 1780 playthroughs |
| hold-2 | spring, umbrella; 8 orders | no cheaper than written | spring; 1 orders | 3444 playthroughs |
| hold-3 | clock; 4 orders | no cheaper than written | clock; 3 orders | 2094 playthroughs |
| hold-4 | cactus, magnet; 6 orders | no cheaper than written | cactus; 4 orders | 3467 playthroughs |
| hold-5 | balloons, duck, fan, ladder, spring; 9 orders | no cheaper than written | ladder, spring; 2 orders | 1206 playthroughs |
| hold-rescue | clock, spring; 12 orders | no cheaper than written | clock, spring; 4 orders | 1576 playthroughs |

## This run

29 December 2026, all 39 levels, 30 seconds a level (the tool's default), 3 processes at once. The earlier report did not record its budget, so "the same as before" is assumed from that default. The search is limited by time, so counts differ from run to run.

Both written answers, gold and ordinary, replay successfully on all 39 levels.

## Shorter golds found

All use the same items as the written gold, so none skips an item. Each was replayed again with `runScript`.

**dutyfree-4**: 10 home, two orders fewer (4, not 6). Orders 1 and 2 each break it if a quarter-second late.

```
wait 1 x>=7.2 right
pack 1 magnet
open 1 right
wait 2 x>=5.8
pack 2 clock
open 2 right
wait 5 x>=3.5
close 2
wait 3 x>=16.3
close 1
```

**dutyfree-6**: 8 home, one order fewer (7, not 8). It survives any one order a quarter-second late.

```
wait 1 x>=11.2
pack 1 ladder
open 1 right
wait 3 x>=4.4
pack 3 clock
open 3 right
wait 2 x>=12.5 ground right
open 1 left
wait 2 x<=11.4
pack 2 magnet
open 2 right
wait 4 x>=9.7
close 1
wait 1 x>=12
open 3 right
wait 1 x>=12.8
close 3
```

**rooftop-rescue**: 7 home, two orders fewer (12, not 14). Orders 2 to 5 each break it if a quarter-second late.

```
wait 2 x>=3.8
pack 1 umbrella
open 1 right
wait 4 x>=4.4
pack 2 cactus
open 2 right
wait 6 x>=1.3
pack 1 spring
after 0.2
open 1 right
after 1.133
close 2
after 5.167
pack 4 ladder
open 4 right
after 6.117
close 1
after 8.617
open 1 right
after 21.9
close 4
wait 4 air
open 4 left
after 0.75
close 1
after 5.333
close 4
```

## Gold without an item at all

The level files do not say which item is the main one, so every kind on every shelf was tried: all copies of that kind were taken away, and gold was searched for again (one search per kind, 16 seconds, another seed, starting from nothing and from whatever beginning of the written gold still works). This was a one-off script, not part of `solve-all.ts`; rerunning that tool drops everything below the table.

**No gold was found without any one kind, on any level. That is not proof that none exists.** The searches are short and random, and some levels got few playthroughs, hold-5 fewest (under 900 per kind). Where the count is 1, nothing the search would use was left on the shelf, so only doing nothing was tried.

"Most home" is the best the search managed, not the best possible.

| Level | Kind removed: most home (playthroughs) |
|---|---|
| checkin-1 | ladder: 0/6 (1) |
| checkin-2 | umbrella: 0/5 (1) |
| checkin-3 | ladder: 0/7 (1) |
| checkin-4 | ladder: 0/7 (1) |
| checkin-5 | ladder: 0/10 (18385); umbrella: 8/10 (16036) |
| checkin-rescue | ladder: 0/7 (1) |
| belts-1 | spring: 0/7 (1) |
| belts-2 | ladder: 6/7 (44786); spring: 6/7 (37489) |
| belts-3 | ladder: 7/8 (33746); cactus: 7/8 (15049) |
| belts-4 | ladder: 2/7 (21433); spring: 2/7 (21194) |
| belts-5 | ladder: 6/8 (12771); spring: 6/8 (9818); cactus: 6/8 (12673) |
| belts-6 | ladder: 7/8 (10300); spring: 0/8 (1) |
| belts-rescue | ladder: 1/8 (6481); spring: 1/8 (7083); cactus: 1/8 (8354) |
| dutyfree-1 | magnet: 0/8 (1) |
| dutyfree-2 | magnet: 0/9 (1) |
| dutyfree-3 | magnet: 0/9 (1) |
| dutyfree-4 | magnet: 0/10 (3769); clock: 9/10 (6458) |
| dutyfree-5 | ladder: 0/10 (19057); clock: 7/10 (13803) |
| dutyfree-6 | ladder: 0/8 (18505); magnet: 0/8 (3700); clock: 0/8 (3722) |
| dutyfree-rescue | ladder: 0/9 (3337); cactus: 0/9 (2378); magnet: 0/9 (2451); clock: 8/9 (4113) |
| wetfloor-1 | duck: 0/6 (1) |
| wetfloor-2 | ladder: 4/8 (5977); duck: 7/8 (13658) |
| wetfloor-3 | ladder: 1/5 (29979); duck: 4/5 (16585) |
| wetfloor-4 | duck: 0/7 (1) |
| wetfloor-5 | spring: 4/9 (20858); duck: 0/9 (12025) |
| wetfloor-6 | ladder: 1/9 (4129); duck: 8/9 (8306) |
| wetfloor-rescue | spring: 3/8 (4251); duck: 0/8 (4873) |
| rooftop-1 | ladder: 1/7 (3313); balloons: 6/7 (9434) |
| rooftop-2 | ladder: 1/8 (4995); umbrella: 7/8 (10129); cactus: 7/8 (10802) |
| rooftop-3 | ladder: 0/8 (4177); fan: 7/8 (7874); balloons: 7/8 (6963) |
| rooftop-4 | fan: 2/6 (4393); balloons: 0/6 (3746) |
| rooftop-5 | umbrella: 0/8 (10466); spring: 1/8 (17402); fan: 2/8 (5689) |
| rooftop-rescue | ladder: 0/7 (6583); umbrella: 0/7 (7105); spring: 0/7 (6483); cactus: 0/7 (6122) |
| hold-1 | ladder: 4/7 (1) |
| hold-2 | umbrella: 7/8 (1946); spring: 0/8 (649) |
| hold-3 | clock: 4/8 (1) |
| hold-4 | cactus: 2/8 (3337); magnet: 7/8 (1179) |
| hold-5 | ladder: 0/13 (483); spring: 1/13 (558); fan: 11/13 (626); duck: 12/13 (721); balloons: 12/13 (872) |
| hold-rescue | spring: 0/7 (649); clock: 3/7 (746) |
