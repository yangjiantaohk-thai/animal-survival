// English / Chinese text.
const D = {
  en: {
    title: 'Animal for Survival',
    worldName: 'World 1: Golden Wind Plains',
    chooseAnimal: 'Choose your animal',
    sky: 'Sky', land: 'Land', water: 'Water',
    lv: 'Lv', baby: 'Baby', young: 'Young', adult: 'Adult',
    shopSoon: 'Animal Shop is coming in Version 2. Save your coins!',
    fly: 'Fly', landBtn: 'Land', sprint: 'Sprint', dash: 'Dash',
    peck: 'Peck', kick: 'Kick', bite: 'Bite', dive: 'Dive', charge: 'Charge', tailSlap: 'Tail slap',
    eat: 'Eat', drink: 'Drink',
    resume: 'Resume', changeAnimal: 'Change animal', language: '中文',
    youDied: 'You died!', livesLeft: 'Lives left: {n}', continue: 'Continue',
    gameOver: 'Game Over', gameOverText: 'You died 5 times. You start again from Level 1 as a baby.',
    tooTired: 'Too tired to fly! Rest on the ground.',
    levelUp: 'Level up! Lv {n}', grewYoung: 'You grew up: now Young!', grewAdult: 'You are an Adult now!',
    newPlace: 'New place: {name}  +{c} 🪙',
    homeFound: 'You found your home! +50 🪙 (rest here to heal)',
    outOfWater: 'Out of water! Get back in fast!',
    hungry: 'You are starving! Find food.', thirsty: 'You are very thirsty! Find water.',
    tutDone: 'Tutorial complete! +30 🪙',
    step: 'Tutorial {i}/{n}',
    tut_move: 'Use the joystick (bottom-left) to move around.',
    tut_look: 'Drag on the right side of the screen to look around.',
    tut_special_sky: 'Tap FLY to take off! Use ▲ ▼ to go up and down. Tap LAND to come down.',
    tut_special_land: 'Hold SPRINT while moving to run super fast!',
    tut_special_water: 'Tap DASH to swim super fast! Use ▲ ▼ to swim up and down.',
    tut_drink: 'Your 💧 bar goes down over time. Go to the water’s edge and tap DRINK.',
    tut_land: 'Fish can only leave the water for a short time. If your 💧 bar runs out, you get hurt!',
    tut_eat_sky: 'Parrots eat berries. Find a bush with red berries and tap EAT.',
    tut_eat_land: 'Horses eat grass. Stand on grass and tap EAT.',
    tut_eat_water: 'Goldfish eat water weeds. Swim to the green weeds and tap EAT.',
    tut_attack: 'A wild animal appeared! Tap the attack button near it to fight.',
    tut_home_sky: 'Find your home: a hole in a giant tree. Follow the 🏠 arrow!',
    tut_home_land: 'Find your home: under a giant oak tree. Follow the 🏠 arrow!',
    tut_home_water: 'Find your home: a rock cave at the bottom of the lake. Follow the 🏠 arrow!',
    tip: 'Tip: wild animals never attack first. Meat eaters fight back if you attack them!',
    map: 'Map', close: 'Close',
    feedback: '💬 Ideas & feedback', fbTitle: '💬 Your ideas', fbSub: 'Tell Dad what you think! He will make the game better.',
    fbHowFun: 'How fun is the game?', fbAbout: 'What is it about?', fbSend: 'Send to Dad 📨',
    fbTooHard: 'Too hard', fbTooEasy: 'Too easy', fbBug: 'Something is broken', fbAnimal: 'New animal idea', fbWorld: 'New world idea',
    fbLooks: 'How it looks', fbSound: 'Sound', fbOther: 'Other',
    fbPlaceholder: 'Write your idea here… What do you like? What should change? What should we add?',
    fbEmpty: 'Write something first 🙂', fbSent: 'Sent! Thank you! 💛', fbShared: 'Thank you! 💛',
    fbCopied: 'Copied! Now paste it in WeChat and send it to Dad 💛', fbCopyManual: 'Select the text, copy it and send it to Dad in WeChat.',
    drowning: 'You are drowning! Swim to the shore!',
    yourAnimals: 'Your animals', shop: '🛒 Animal Shop', back: '← Back', all: 'All', owned: '✓ Owned',
    notEnough: 'Not enough coins! You need {n} more 🪙', bought: 'You got a {name}! Tap it to play.',
    shopNote: '🌿 plant eater · 🍖 meat eater. Meat eaters must hunt to eat. New animals start as babies.',
    chooseWorld: 'Choose a world', reachLv: 'Reach Lv {n} to unlock', travel: '🗺️ Travel to another world',
    worldNote: 'Each world has its own animals, places and a home to find. Level up to unlock more worlds!',
    newWorld: 'New world unlocked: {name}!', sound: 'Sound',
    tut_eat_meat: 'Meat eaters must hunt! Defeat an animal, then stand next to it and tap EAT.',
    claw: 'Claw', headbutt: 'Headbutt', stomp: 'Stomp',
  },
  zh: {
    title: '动物求生',
    worldName: '第一个世界：金风草原',
    chooseAnimal: '选择你的动物',
    sky: '天空', land: '陆地', water: '水里',
    lv: '等级', baby: '幼崽', young: '少年', adult: '成年',
    shopSoon: '动物商店在第 2 版开放，先攒金币吧！',
    fly: '飞', landBtn: '降落', sprint: '冲刺', dash: '加速',
    peck: '啄', kick: '踢', bite: '咬', dive: '俯冲', charge: '冲撞', tailSlap: '甩尾',
    eat: '吃', drink: '喝水',
    resume: '继续游戏', changeAnimal: '换动物', language: 'English',
    youDied: '你死了！', livesLeft: '剩余生命：{n}', continue: '继续',
    gameOver: '游戏结束', gameOverText: '你死了 5 次，要从第 1 级的幼崽重新开始。',
    tooTired: '太累了，飞不动了！先在地上休息。',
    levelUp: '升级了！等级 {n}', grewYoung: '你长大了：现在是少年！', grewAdult: '你已经成年了！',
    newPlace: '发现新地方：{name}  +{c} 🪙',
    homeFound: '你找到家了！+50 🪙（在家里休息可以回血）',
    outOfWater: '离开水了！快回到水里！',
    hungry: '你快饿死了！快找吃的。', thirsty: '你太渴了！快找水喝。',
    tutDone: '教学完成！+30 🪙',
    step: '教学 {i}/{n}',
    tut_move: '用左下角的摇杆移动。',
    tut_look: '在屏幕右边拖动，可以转动视角。',
    tut_special_sky: '点“飞”起飞！用 ▲ ▼ 上升下降，点“降落”回到地面。',
    tut_special_land: '移动时按住“冲刺”，可以跑得超级快！',
    tut_special_water: '点“加速”可以游得超级快！用 ▲ ▼ 上浮下潜。',
    tut_drink: '💧 会慢慢减少。走到水边，点“喝水”。',
    tut_land: '鱼只能离开水一小会儿。💧 用完就会受伤！',
    tut_eat_sky: '鹦鹉吃浆果。找到有红色浆果的灌木，点“吃”。',
    tut_eat_land: '马吃草。站在草地上，点“吃”。',
    tut_eat_water: '金鱼吃水草。游到绿色的水草旁边，点“吃”。',
    tut_attack: '出现了一只野生动物！靠近它，点攻击按钮。',
    tut_home_sky: '找到你的家：一棵大树上的树洞。跟着 🏠 箭头走！',
    tut_home_land: '找到你的家：一棵大橡树的树下。跟着 🏠 箭头走！',
    tut_home_water: '找到你的家：湖底的岩石洞。跟着 🏠 箭头走！',
    tip: '提示：野生动物不会主动攻击你。但如果你先攻击，吃肉的动物会还手！',
    map: '地图', close: '关闭',
    feedback: '💬 想法和建议', fbTitle: '💬 你的想法', fbSub: '告诉爸爸你的想法！他会让游戏变得更好。',
    fbHowFun: '游戏好玩吗？', fbAbout: '关于什么？', fbSend: '发给爸爸 📨',
    fbTooHard: '太难了', fbTooEasy: '太简单', fbBug: '有东西坏了', fbAnimal: '新动物', fbWorld: '新世界',
    fbLooks: '画面', fbSound: '声音', fbOther: '其他',
    fbPlaceholder: '在这里写你的想法……喜欢什么？要改什么？想加什么？',
    fbEmpty: '先写点什么吧 🙂', fbSent: '发送成功！谢谢你！💛', fbShared: '谢谢你！💛',
    fbCopied: '已复制！打开微信粘贴，发给爸爸 💛', fbCopyManual: '选中文字复制，然后在微信里发给爸爸。',
    drowning: '你快淹死了！快游到岸边！',
    yourAnimals: '你的动物', shop: '🛒 动物商店', back: '← 返回', all: '全部', owned: '✓ 已拥有',
    notEnough: '金币不够！还差 {n} 🪙', bought: '你得到了{name}！点它就能开始玩。',
    shopNote: '🌿 吃植物 · 🍖 吃肉。吃肉的动物要捕猎才能吃饱。新动物从幼崽开始。',
    chooseWorld: '选择世界', reachLv: '达到等级 {n} 解锁', travel: '🗺️ 去别的世界',
    worldNote: '每个世界都有自己的动物、地点和要找的家。升级可以解锁更多世界！',
    newWorld: '解锁新世界：{name}！', sound: '声音',
    tut_eat_meat: '吃肉的动物要捕猎！先打败一只动物，然后站在它旁边点“吃”。',
    claw: '抓', headbutt: '顶撞', stomp: '踩踏',
  },
};

let lang = localStorage.getItem('as_lang') || 'en';

export function t(k, vars) {
  let s = D[lang][k] ?? D.en[k] ?? k;
  if (vars) for (const v in vars) s = s.replace(`{${v}}`, vars[v]);
  return s;
}
export const getLang = () => lang;
export function toggleLang() {
  lang = lang === 'en' ? 'zh' : 'en';
  localStorage.setItem('as_lang', lang);
  applyI18n();
}
export function nameOf(obj) {
  return obj[lang] ?? obj.en;
}
export function applyI18n() {
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
}
