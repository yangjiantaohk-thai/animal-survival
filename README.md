# Animal for Survival 🐾 — Version 3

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
| Pinch on the game view | Mouse wheel | Camera closer / further |
| ⟲ button (top right) | | Back to the normal view (also undoes page zoom) |
| 🔄 button (top right) | | Switch animal and/or world without going back to the title screen |
| Minimap | M | Big map |

## What's in the game

**Version 1**
- Three free starter animals: Parrot (sky), Horse (land), Goldfish (water). Every animal starts as a baby and grows up (Baby → Young → Adult).
- 7-step tutorial (first time only), ending with "find your home". Home is safe and heals you.
- Hunger and thirst bars. Water animals can leave the water only briefly.
- Wild animals never attack first: plant eaters run away, meat eaters fight back only after you attack them.
- Coins for defeating animals, levelling up, exploring, discovering named places and finding homes.
- Die 10 times → back to Level 1 as a baby. Minimap with fog of war, plus a big map. Progress is saved on the device.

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

**Version 3: play with friends online**
- 👫 *Play with friends* (start screen and in-game menu): type a nickname, make a room (gets a code like `TIGER-4821`), and invite friends with a link via WeChat; or join with a friend's code.
- Friends appear in your world with their animal, a name tag and a blue dot on the map. The room maker picks the world; friends who join go straight there (even if they haven't unlocked it yet). If the room maker travels, friends get a "follow" button.
- Quick chat bubbles (💬): Hi! / Follow me! / Help! / Look! / Friends! / Haha. No free typing, to keep it safe.
- "Friends can attack each other" switch (off by default, only the room maker can change it). Beating a friend gives +15 coins.
- How it works: no server of our own and no accounts. Positions go through a free public MQTT relay (EMQX, with HiveMQ and Mosquitto as backups) on a private topic named by the room code. Only the nickname, animal, position and simple actions are sent.
- Shared wild animals: when friends are in the same world, one player's game (the one with the smallest internal id) runs all wild animals and sends their positions 4 times a second, so everyone sees the same animals. Plant eaters run from whoever is closest; meat eaters chase whoever attacked them. Hits, kills (coins/XP go to whoever made the kill) and eating meat are all shared. If that player leaves, another friend's game takes over automatically.
- ⌨️ Text chat: up to 80 characters, with a simple bad-word filter, and links and phone numbers are hidden. Messages show in a small chat box and as a bubble over the player.
- 🎙️ Voice chat (hold-to-talk): peer-to-peer audio (WebRTC) using public STUN servers, including ones that work in mainland China. There is no TURN relay, so on some mobile networks the voice connection may fail; text chat still works then.
- Limits: the free relay has no guarantee of uptime; anyone who knows a room code can join that room.

**Update 3.1: easier to find food**
- Glowing icons float over the nearest food your animal can eat (🍓 berries for birds, 🌿 water weeds for fish, 🍖 meat for meat eaters) and over the nearest place to drink (💧). They get bigger with distance so you can see them from far away.
- The same icons show on the minimap.
- When hunger or thirst gets low, an arrow at the bottom points to the nearest food or water with the distance. Grass eaters are reminded that grass is food.

**Update 3.3 (feedback: "not enough animals")**
- 60% more wild animals in every world. Plant eaters live in herds (3–4) and small fish in schools (6) that stay together and all run when one is attacked; wolves hunt in packs of 3.
- Ambient life: butterflies flutter around you (not in the snow world) and flocks of birds fly in V formation overhead.
- Phones hide animals further than 110 m (160 m on bigger screens) to stay smooth.

**Update 3.4: real animal models (feedback: "not realistic enough")**
- The horse, deer, reindeer, wolf, fox, arctic fox and bison now use real animated 3D models by Quaternius (CC0, from poly.pizza, see `public/models/CREDITS.md`) with proper walk, gallop, idle, eating, attack and death animations. Other animals still use the built-in shapes until free models are found for them.
- Cow, donkey, alpaca and white horse models are included for the planned farm and stable.

**Update 3.5: farm and landmarks (feedback: "more scenery and props, like a stable")**
- 🌾 Sunny Farm in Golden Wind Plains: a stable with stalls and hay, a farmhouse, a turning windmill, a fenced paddock with a water trough, a dirt yard and hay bales. Cows, donkeys, alpacas and white horses (real models) live in the paddock and are also in the Animal Shop.
- A landmark in every other world: ❄️ Igloo Village with a flickering campfire, 🌴 a stepped jungle temple with vines, ⛰️ a log cabin and lookout tower, 👑 golden castle ruins with towers, an arch and a throne. Each is a new place to discover.

**Update 3.6: people and riding (feedback: "add people; people can ride horses")**
- Farmers (CC0 "Animated Human" by Quaternius, dressed with different shirt / trouser / hair colours) walk between the stable, farmhouse, windmill, trough and hay bales, and stop to work.
- Two riders trot around Sunny Farm on a brown horse and a white horse.
- 🧑 Rider button for the player's horse, white horse, donkey or zebra (when it uses a real model): puts a rider on your back; remembered per animal.
- Dev pages: `rider.html` for checking the riding pose.

**Update 3.7 (feedback: "animals walk through rocks and fences", "not enough grass")**
- Collisions: every rock bigger than a pebble, the paddock fence (with a gate on the yard side), building walls and trees now block movement for you and for wild animals; you can no longer walk through animals either. Colliders are kept in a grid so the checks stay fast.
- Meadow grass: within ~46 m of you (34 m on phones) the ground is covered with a short, even carpet of fine grass blades (15–35 cm) that sway in the wind, plus a fine grass texture on the ground itself; the farm paddock has short grazed grass. It is built in 16 m chunks a little at a time so the game doesn't stutter.

**Update 3.8 (feedback: "no zoom, and after zooming in I couldn't get back")**
- The phone browser can no longer zoom the whole page (pinch and double-tap are blocked; iPhone ignores the usual setting).
- Pinch with two fingers on the game view (or use the mouse wheel) to move the camera closer or further away.
- ⟲ button under the pause button: camera back to normal, and it also resets any page zoom.

**Update 3.9 (feedback: "the worlds all look the same")** – every world now has its own style:
- 🌾 Plains: patches of wildflowers, fluffy white clouds, lawn grass, the farm.
- ❄️ Tundra: polar twilight sky with a moving aurora, ice-crystal spires, snowdrifts, ice floes on the lake, sparkling snow ground, no grass.
- 🌴 Jungle: ferns instead of grass, palm trees along the water, red/orange/pink tropical flowers, lily pads with lotus flowers, low mist, mossy ground.
- ⛰️ Peaks: much higher and steeper mountains, giant boulders, stone cairns, short alpine grass with tiny flowers, clouds drifting around the peaks, gritty rock ground.
- 👑 Savanna: tall golden grass, baobab trees, termite mounds, Pride Rock, orange-red cracked earth, pink sunset clouds.

**Update 4.0: more to do (feedback: "make it more fun to play")**
- 📜 Quests: three goals always on screen (top left, tap to fold): eat, drink, travel, sprint/fly/swim, defeat a certain animal, defeat any animals, discover places, find your home, find golden stars, level up. Each pays coins and XP and is replaced by a new one. Quests are kept per world.
- ✨ Golden stars: 8 hidden in every world (some on hill and mountain tops, one near the landmark), each with a light beam you can see from far away and a ✨ on the minimap when close. +25 coins each, +300 for finding all 8 in a world.

**Update 4.1 (feedback: "10 hearts back every day", "more powers", "customise your avatar", "choose to be human")**
- ❤️ New day, new lives: the first time you play each day, every animal gets all 10 lives back.
- ⚡ Powers (orange buttons next to the action buttons, keys 1 / 2): two per kind of animal, the first unlocks at Lv 2 and the second at Lv 4, each with a cooldown.
  - Birds: 🌪️ Wind Gust (blows animals in front away and hurts them), 👁️ Eagle Eye (20 s: every golden star shows on the map).
  - Land animals: 📢 Roar (everything nearby runs away), 💥 Ground Stomp (hits everything around you; the screen shakes).
  - Water animals: 🫧 Bubble Shield (5 s of no damage), 🌀 Whirlpool (pulls animals in and hurts them).
  - Person: 📢 Roar and 👁️ Eagle Eye.
- 🎨 Customise (button top right): body colour (or shirt colour for the person) and an accessory (crown, cap, party hat, flower, bow, scarf, sunglasses). Saved per animal, and friends see it.
- 🧑 Play as a person (free, in "Your animals"): walk, run, punch, eat berries. Walk up to a horse, white horse, donkey or zebra and tap 🐎 to ride it (you get the horse's speed and kick); tap ⬇️ to get off and the horse stays there. Horses and farm animals are calm around people. Friends see you riding.

**Pony Farm Adventure**
- Choose the horse and Golden Wind Plains. Follow the star to Sunny Farm, then pass three flags around the windmill to unlock the farm cap in Customise. The first ride is untimed, and hunger and thirst drop more slowly during the solo guided ride.
- After your first finish, select **Try a timed ride** and cross the glowing start marker. Your fastest time is saved on this device. **Free play** lets you leave the trail and explore.

**Parrot Ring Flight**
- Choose the parrot and Golden Wind Plains. Take off and fly to the golden beacon, then fly through three rings. The guide points you toward the next target and tells you when to climb or descend. Finishing the untimed first flight unlocks goggles in Customise.
- Return to the beacon to race your own best time. The record is saved on this device.

**Goldfish Treasure Trail**
- Choose the goldfish and Golden Wind Plains. Find the green beacon in Blue Mirror Lake and collect three pearls at different depths. The first swim is untimed and unlocks a pearl crown in Customise.
- Return to the beacon to start a timed swim. Your best time is saved on this device.

**Recommended quests**
- The quest panel highlights one suggested goal and shows two optional goals. Recommendations favor your movement ability, low food or water, and a nearby undiscovered home.
- Each world keeps separate task progress for land, sky, and water animals. Aquatic animals get swimming, feeding, and other water-friendly goals. Compatible older quests carry over with their progress.

**Relaxed exploration**
- Pick a solo play style before choosing an animal. Relaxed exploration slows hunger and thirst and lets you continue from your discovered home or the starting area without losing a life, level, or XP.
- The choice is saved on the device. Friends’ rooms use the survival rules.

## Coming next

- More ideas from the feedback form
