# Voidbore

A 3D tunnel shooter in the style of Operius, with its own code, models, shaders and synthesised sound. Twenty sectors, each with its own procedural surface, then an endless loop.

Play: run `npm install` and `npm run build`, then open `dist/index.html` in a browser with WebGL 2. The build is one file and works offline.

## Controls

| | Steer | Fire |
|---|---|---|
| One pilot | A D or left/right arrows | Space |
| Two pilots, first | A D | W or Space |
| Two pilots, second | left/right arrows | up arrow or Enter |
| Gamepad | stick or D-pad | any face button |
| Touch | hold either side of the screen | automatic |

Esc pauses.

## Rules

- Five gates clear a sector. A missed gate is replaced by another.
- Final score is points times a multiplier that grows by 0.1 per sector passed.
- Bosses are in sectors 5, 10, 15 and 20. The first three can be skipped by taking the gates. Sector 20 needs the kill.
- Pilot mode starts with one shield. Classic mode is one hit, like the original.

## Work on it

    npm install
    npm run build                                  # writes dist/index.html
    npm test                                       # bot plays every sector without graphics
    node tools/flow.mjs shots/flow                 # real key presses through every screen, in Chrome
    sh tools/look.sh shots/look high 1-10 11-20    # screenshots of all sectors
    node tools/fps.mjs auto 1920x1080 2,18,20      # real frame rate

Run at most two Chrome captures at once on integrated graphics. Three made the driver drop a WebGL context.

`src/themes.js` holds the 20 sectors, `src/surfaces.js` their wall shaders, `src/sim.js` the rules. The rules know nothing about rendering or sound.
