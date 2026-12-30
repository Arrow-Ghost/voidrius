# Voidrius

A 3D tunnel shooter in the style of Operius, with its own code, models, shaders and synthesised sound. Twenty sectors named after electronics and computer science ideas, each with its own procedural surface, then an endless loop.

Play it: https://voidrius.vercel.app

Run it yourself: `npm install` and `npm run build`, then open `dist/index.html` in a browser with WebGL 2. The build is one file and works offline.

## Controls

| | Steer | Fire |
|---|---|---|
| One pilot | A D or left/right arrows | automatic (Space if auto-fire is off) |
| Two pilots, first | A D | W or Space |
| Two pilots, second | left/right arrows | up arrow or Enter |
| Gamepad | stick or D-pad | any face button |
| Phone or tablet | hold either side of the screen | automatic |

Esc pauses.

## Rules

- The gun fires by itself. A gate passes every ten seconds, and each one upgrades the gun: Blaster, Rapid blaster, Twin blaster, Tri spread, Rapid twin. The fifth gate ends the sector, and the next sector starts on the Blaster.
- The bar at the top is the power timer. A segment lasts 17 seconds. When one runs out, the gun drops a level.
- A hit costs a shield and the whole gun. Without a shield it ends the run.
- Enemies circle ahead of you and dive one at a time. They flash and rear back first. Others burst out of the walls, overtake from behind or charge in formation. New attacks appear as the sectors go on.
- Final score is points times a multiplier that grows by 0.1 per sector passed.
- Bosses are in sectors 5, 10, 15 and 20. The first three can be skipped by taking the gates. Sector 20 needs the kill.
- Pilot mode starts with one shield. Classic mode is one hit.

## Work on it

    npm install
    npm run build                                  # writes dist/index.html
    npm test                                       # gun and gate rules, then a bot plays every sector
    node tools/flow.mjs shots/flow                 # real key presses through every screen, in Chrome
    node tools/devices.mjs shots/dev               # six phone and tablet sizes
    node tools/title.mjs shots/title               # the title screen: flying, sector dial, launch
    node tools/turn.mjs                            # how smoothly the ship turns
    sh tools/look.sh shots/look high 1-10 11-20    # screenshots of all sectors
    node tools/fps.mjs auto 1920x1080 2,18,20      # real frame rate

Run at most two Chrome captures at once on integrated graphics. Three made the driver drop a WebGL context.

    node tools/foes.mjs shots/foes.png 5           # portraits of every enemy

`src/foes.js` holds the enemy models and their material, `src/city.js` the city of sector 7, `src/themes.js` the 20 sectors, `src/surfaces.js` their wall shaders, `src/sim.js` the rules. The rules know nothing about rendering or sound.
