# Animal for Survival 🐾 — Version 2

A 3D animal survival game for phones, iPads and computers (English / 中文).

## Run it on this computer

```bash
npm install
npm run dev
```

Open http://localhost:5199. Phones and iPads on the **same Wi‑Fi** can open the "Network" address that the command prints.

## How to play

| Touch | Keyboard | What it does |
|---|---|---|
| Joystick (bottom-left) | W A S D | Move |
| Drag on the screen | Mouse drag | Look around |
| Fly / Sprint / Dash | F, or hold Shift (horse) | Special move |
| ▲ ▼ | Space / Shift | Fly or swim up and down |
| Eat / Drink | E | Shows up when there is food or water nearby |
| Red button | J | Attack (Peck / Kick / Bite; Dive while flying, Charge while sprinting) |
| Minimap | M | Big map |

## What's in the game

**Version 1**
- Three free starter animals: Parrot (sky), Horse (land), Goldfish (water). Every animal starts as a baby and grows up (Baby → Young → Adult).
- 7-step tutorial (first time only), ending with "find your home". Home is safe and heals you.
- Hunger and thirst bars. Water animals can leave the water only briefly.
- Wild animals never attack first: plant eaters run away, meat eaters fight back only after you attack them.
- Coins for defeating animals, levelling up, exploring, discovering named places and finding homes.
- Die 5 times → back to Level 1 as a baby. Minimap with fog of war, plus a big map. Progress is saved on the device.

**Version 2**
- Five worlds: 🌾 Golden Wind Plains (Lv 1), ❄️ Frostfang Tundra (Lv 3, snowfall), 🌴 Misty Jungle (Lv 5, rain and a river), ⛰️ Thunder Peak (Lv 7, high mountains), 👑 Kingdom of Legends (Lv 10, sunset savanna). Each world has its own animals, named places and homes. A world unlocks for an animal once that animal reaches the level shown.
- Animal Shop with 37 animals (sky, land, water), including toucan, owl, eagle, deer, zebra, giraffe, elephant, rhino, fox, wolf, jaguar, snow leopard, bear, polar bear, tiger, lion, salmon, piranha, seal, dolphin, crocodile, shark and orca.
- Meat eaters hunt: defeat an animal, then eat from it. Plant eaters eat grass, berries or water weeds.
- Sound, made in the browser: wind, rain, birds and underwater ambience; footsteps, wing flaps, splashes, attacks and hits; coin, level-up, discovery and home jingles; animal calls (howls, roars, screeches, trumpets). Mute button in the menu and on the start screen.

**Update 2.2 (after the first play test)**
- More realistic animals: fur / feather / scale / hide textures, darker backs and lighter bellies, one smooth body shape, jointed legs with knees and hocks, hooves and paws, feathered wings and fanned tails, fish that bend as they swim, glossy eyes, proper big-cat faces. Animations: walking and galloping gaits, breathing, ear flicks, head turns, tail sway, wing gliding.
- Harder start: hunger and thirst fall faster, each bite or sip fills less, slower healing, babies are weaker, more XP per level, prey notices you sooner and runs faster, meat eaters fight back harder and chase further, stamina runs out faster, falling from high up hurts, and land animals can drown in deep water. Wild animals still never attack first.
- 💬 Ideas & feedback form (start screen and menu): she writes ideas and sends them to Dad via WeChat.
- `viewer.html` (dev only): shows every animal side by side for checking models.

## Coming next

- Version 3: online play with friends (attacking each other is optional)
