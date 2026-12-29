# Unaccompanied Baggage

![The title screen: a crowd of suitcases with eyes and legs in front of a plane](docs/pictures/title.jpg)

Lost suitcases grow legs and march to their own flight, never stopping. You choose who carries what, then open him at the right moment. Every tool is also a passenger.

**[Download the game](https://github.com/Gear-Box-Git/UnaccompaniedBaggage/releases)** for a browser, Windows, macOS (Apple silicon) or Linux. [How to start it, and all controls](PLAYING.md). [What changed](CHANGELOG.md).

| | |
|---|---|
| ![A spring throws a bag over a gap in Baggage belts](docs/pictures/belts-2.jpg) | ![A duck ferries a bag across the flooded arrivals hall](docs/pictures/wetfloor-5.jpg) |
| ![Bags drop from a roof at sunset](docs/pictures/rooftop-2.jpg) | ![The hold leans, and crates slide](docs/pictures/hold-rescue.jpg) |

- 33 levels in six areas and six rescue levels, story scenes and two endings
- Nine items, four kinds of bag, exact rewind without limits, and orders while time is stopped
- Two players on one screen, stickers, and a level editor that shares levels as files
- Mouse, touch, keyboard and controller, all remappable, with settings for text size, contrast, movement, colour and time

## Working on it
Node 22 or newer. `npm ci`, then:

| | |
|---|---|
| `npm run dev` | play at http://localhost:5173 |
| `npm test`, `npm run typecheck` | rules, every level's answers, known shortcuts, saves, imports |
| `node tests/e2e/ui.mjs [--only mouse,keys]` | plays the real interface in Chromium (needs Playwright) |
| `npm run build` | one page, `dist/index.html`, that also runs by double-clicking it |
| `node tools/package.mjs web` or `desktop` | the release files for this system |
| `npm run sim -- levels/belts-2.json trace gold` | follows a level's answer in words |

[Design](docs/DESIGN.md), [decisions](docs/DECISIONS.md), [status](docs/STATUS.md), [the design artifact in words](docs/ARTIFACT.md), [third-party parts](THIRD-PARTY.md). No licence has been chosen yet, so all rights are reserved.
