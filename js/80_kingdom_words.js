// =========================================================================
// 80. ONE SENTENCE -> A KINGDOM: THE WORDS (2027-01-01).
// A player writes one sentence, in Hebrew or English (or only emojis). This file reads it with a word list, no server
// and no paid AI: creatures, what they do, the place, how many sides, the weather, who leads. The result is a RECIPE, a
// short string like `ice.night~2~dragon+steal*3,wolf~!golem`. Everything after this file is built from the recipe alone,
// so the same recipe is the same battle on every phone, and only words from our own list ever reach another player.
// What it does not know it says: KW.read(text).unknown lists the words it skipped.
// Pure text: no three.js, no DOM, no game numbers. docs/KINGDOMS.md
// =========================================================================
const KW = (() => {
  // ---- creatures: id | emoji | Hebrew stems | English stems | Hebrew plural | English plural | size t s m l h | pace | powers | body (js/81) ----
  // A stem matches with any ending from SUF; `=word` matches only as written.
  const C = {};
  const A = (id, em, he, en, hp, ep, size, pace, powers, look) => { C[id] = { id, em, he: he.split(' '), en: en.split(' '), hp, ep, size, pace, powers: powers ? powers.split(' ') : [], look }; };
  // fliers
  A('dragon', '🐉', 'דרקונ דרקון', 'dragon drake wyvern', 'דרקונים', 'dragons', 'h', .95, 'fly fire', { p: 'dragon', a: '#c0392b', b: '#f0b35a', c: '#5a1410' });
  A('bat', '🦇', 'עטלפ עטלף', 'bat', 'עטלפים', 'bats', 's', 1.5, 'fly', { p: 'bird', a: '#4b3b5c', b: '#7a6391', c: '#2c2238', wing: 'bat', ear: 1, beak: 0 });
  A('eagle', '🦅', 'נשר נשרימ עיט עיטימ =בז =בזימ נצימ ינשופ', 'eagle hawk falcon vulture owl', 'נשרים', 'eagles', 'm', 1.45, 'fly', { p: 'bird', a: '#6b4526', b: '#f2e9d8', c: '#f0a92b', wing: 'big' });
  A('crow', '🐦‍⬛', 'עורב ציפור ציפורימ יונ יונימ', 'crow raven bird pigeon seagull', 'עורבים', 'crows', 's', 1.45, 'fly', { p: 'bird', a: '#23232e', b: '#3a3a4a', c: '#e8a33d' });
  A('parrot', '🦜', 'תוכי תוכימ', 'parrot', 'תוכים', 'parrots', 's', 1.4, 'fly', { p: 'bird', a: '#27ae60', b: '#f1c40f', c: '#e74c3c' });
  A('bee', '🐝', 'דבור דבורימ צרע צרעות יתוש זבוב כוורת', 'bee wasp hornet mosquito fly flies', 'דבורים', 'bees', 't', 1.6, 'fly', { p: 'bug', a: '#f4c430', b: '#2b2118', c: '#eaf6ff' });
  A('butterfly', '🦋', 'פרפר', 'butterfly butterflies moth', 'פרפרים', 'butterflies', 's', 1.25, 'fly', { p: 'bird', a: '#3d2b56', b: '#3d2b56', c: '#ff7ac8', wing: 'fan', beak: 0 });
  A('fairy', '🧚', 'פיה פיות פיית פיו', 'fairy fairies pixie', 'פיות', 'fairies', 's', 1.35, 'fly heal', { p: 'biped', a: '#ff9ad5', b: '#ffe3c8', c: '#fff2a8', wing: 'fan', glow: 1, hat: 'none' });
  A('angel', '👼', 'מלאכימ מלאך', 'angel cherub', 'מלאכים', 'angels', 'm', 1.05, 'fly heal', { p: 'biped', a: '#f7f4ea', b: '#f3cfa8', c: '#ffd54a', wing: 'big', hat: 'halo' });
  A('demon', '😈', 'שד שדימ שטנ שטנימ =דמון דמונ', 'demon devil imp', 'שדים', 'demons', 'm', 1.15, 'fly fire', { p: 'biped', a: '#a3201a', b: '#d1443a', c: '#2a0b0b', wing: 'bat', horns: 1, tail: 1, weapon: 'fork' });
  A('griffin', '🦅', 'גריפינ', 'griffin gryphon', 'גריפינים', 'griffins', 'l', 1.2, 'fly', { p: 'quad', a: '#b9803f', b: '#f2e9d8', c: '#f0a92b', wing: 'big', beak: 1, tail: 'tuft' });
  A('phoenix', '🔥', 'עופ_חול פניקס', 'phoenix', 'עופות חול', 'phoenixes', 'm', 1.35, 'fly fire undead', { p: 'bird', a: '#ff6a1f', b: '#ffd23f', c: '#fff3b0', wing: 'big', glow: 1 });
  A('ufo', '🛸', 'חללית צלחת_מעופפת עבמ', 'ufo spaceship saucer', 'חלליות', 'UFOs', 'm', 1.15, 'fly blink', { p: 'thing', s: 'ufo', a: '#aab6c6', b: '#63f5c0', c: '#39435a', legs: 0 });
  A('plane', '✈️', 'מטוס רחפנ מסוק', 'plane airplane jet drone helicopter', 'מטוסים', 'planes', 'm', 1.55, 'fly', { p: 'thing', s: 'plane', a: '#dfe5ec', b: '#e74c3c', c: '#2d3e50', legs: 0 });
  A('balloon', '🎈', 'בלונ בלון', 'balloon', 'בלונים', 'balloons', 's', .8, 'fly split', { p: 'thing', s: 'balloon', a: '#e8425a', b: '#ffffff', c: '#8a1f30', legs: 0 });
  // beasts
  A('wolf', '🐺', 'זאב תנ תנימ', 'wolf wolves jackal werewolf', 'זאבים', 'wolves', 'm', 1.5, 'pack', { p: 'quad', a: '#6c7280', b: '#c7ccd6', c: '#2c2f38', ear: 'pt', tail: 'bush', snout: 1 });
  A('fox', '🦊', 'שועל', 'fox foxes', 'שועלים', 'foxes', 's', 1.65, 'weave', { p: 'quad', a: '#e0702a', b: '#fff2e2', c: '#3a2418', ear: 'pt', tail: 'bush', snout: 1 });
  A('dog', '🐶', 'כלב כלבלב', 'dog puppy puppies hound poodle', 'כלבים', 'dogs', 's', 1.45, 'pack', { p: 'quad', a: '#b57a44', b: '#f3e3cc', c: '#5b3a20', ear: 'flop', tail: 'up', snout: 1 });
  A('cat', '🐱', 'חתול', 'cat kitten kitty', 'חתולים', 'cats', 's', 1.5, 'hop', { p: 'quad', a: '#e79a45', b: '#fff0dd', c: '#6b3c16', ear: 'pt', tail: 'up', snout: 0 });
  A('lion', '🦁', 'אריה אריות לביא לביאות', 'lion lioness', 'אריות', 'lions', 'l', 1.3, 'roar', { p: 'quad', a: '#d9a441', b: '#f6e0ad', c: '#8a4b1d', mane: 1, tail: 'tuft', ear: 'rd', snout: 1 });
  A('tiger', '🐯', 'נמר טיגריס פנתר ברדלס', 'tiger leopard panther cheetah jaguar', 'נמרים', 'tigers', 'l', 1.6, 'hop', { p: 'quad', a: '#ef8a2b', b: '#fff1dc', c: '#1f1712', stripes: 1, tail: 'up', ear: 'rd', snout: 1 });
  A('bear', '🐻', 'דוב דובימ דובי פנדה', 'bear panda grizzly', 'דובים', 'bears', 'l', .95, 'armor', { p: 'quad', a: '#7a5233', b: '#c99b6b', c: '#2f1f14', ear: 'rd', tail: 'nub', snout: 1, fat: 1.35 });
  A('elephant', '🐘', 'פיל ממות', 'elephant mammoth', 'פילים', 'elephants', 'h', .75, 'armor', { p: 'quad', a: '#8d97a6', b: '#b9c1cc', c: '#f4efe2', trunk: 1, tusk: 1, ear: 'big', tail: 'thin', fat: 1.5 });
  A('horse', '🐴', 'סוס סוסימ זברה חמור גמל', 'horse pony zebra donkey camel stallion', 'סוסים', 'horses', 'm', 1.7, '', { p: 'quad', a: '#8a5a33', b: '#a9764a', c: '#2b1a10', neck: 1, tail: 'bush', ear: 'pt', snout: 1, legs: 1.3, maneLine: 1 });
  A('unicorn', '🦄', 'חד_קרנ חדקרנ חדיקרנ חדי_קרנ', 'unicorn', 'חדי קרן', 'unicorns', 'm', 1.6, 'heal', { p: 'quad', a: '#fbf7ff', b: '#ffffff', c: '#ff8ad8', neck: 1, tail: 'bush', ear: 'pt', snout: 1, legs: 1.3, maneLine: 1, horn: '#ffd54a' });
  A('cow', '🐮', 'פר פרה פרות שור שוורימ בופלו תאו', 'cow bull ox buffalo bison minotaur', 'פרות', 'cows', 'l', 1, 'charge', { p: 'quad', a: '#f4f1ea', b: '#2d2622', c: '#e9d9b6', horns: 1, tail: 'tuft', ear: 'flop', snout: 1, spots: 1, fat: 1.2 });
  A('pig', '🐷', 'חזיר', 'pig piglet boar hog', 'חזירים', 'pigs', 's', 1.15, '', { p: 'quad', a: '#f4a6b5', b: '#ffc9d3', c: '#d9748a', ear: 'pt', tail: 'nub', snout: 1, fat: 1.35, legs: .7 });
  A('sheep', '🐑', 'כבש כבשה כבשימ עז עזימ תיש', 'sheep lamb goat ram', 'כבשים', 'sheep', 's', 1.05, '', { p: 'quad', a: '#f6f3ec', b: '#fffdf7', c: '#3a3434', ear: 'flop', tail: 'nub', snout: 1, wool: 1, legs: .8 });
  A('rabbit', '🐰', 'ארנב שפנ', 'rabbit bunny bunnies hare', 'ארנבים', 'rabbits', 't', 1.6, 'hop many', { p: 'quad', a: '#efe7dc', b: '#ffffff', c: '#f3a8b8', ear: 'long', tail: 'nub', snout: 0, fat: 1.15, legs: .7 });
  A('mouse', '🐭', 'עכבר עכברוש חולד אוגר', 'mouse mice rat hamster', 'עכברים', 'mice', 't', 1.5, 'many', { p: 'quad', a: '#9b8f88', b: '#e7ddd5', c: '#f0a5ae', ear: 'rd', tail: 'thin', snout: 1, legs: .6 });
  A('monkey', '🐵', 'קופ קופימ גורילה שימפנזה קופיפ', 'monkey ape gorilla chimp', 'קופים', 'monkeys', 'm', 1.35, 'weave', { p: 'biped', a: '#6b452a', b: '#e2b78a', c: '#3a2413', tail: 1, ear: 1, hat: 'none', fists: 1 });
  A('crocodile', '🐊', 'תנינ תנין לטאה לטאות איגואנה', 'crocodile alligator lizard gecko', 'תנינים', 'crocodiles', 'l', 1, 'armor', { p: 'quad', a: '#4f7f3a', b: '#c9d99a', c: '#2c4a20', tail: 'rep', snout: 2, legs: .55, ridge: 1 });
  A('dino', '🦖', 'דינוזאור דינו טירקס טי_רקס', 'dinosaur dino trex raptor', 'דינוזאורים', 'dinosaurs', 'h', 1.05, 'roar', { p: 'rex', a: '#5f9a3e', b: '#d8e2a0', c: '#33521f' });
  A('turtle', '🐢', 'צב צבימ צבי', 'turtle tortoise', 'צבים', 'turtles', 'm', .55, 'armor shell', { p: 'quad', a: '#7fa650', b: '#c9d99a', c: '#5b3e22', shell: 1, tail: 'nub', snout: 0, legs: .6 });
  A('frog', '🐸', 'צפרדע קרפד', 'frog toad', 'צפרדעים', 'frogs', 's', 1.1, 'hop', { p: 'blob', a: '#58b947', b: '#d8f0a8', c: '#27691f', frog: 1 });
  A('penguin', '🐧', 'פינגוינ פינגווינ', 'penguin', 'פינגווינים', 'penguins', 's', 1, 'many', { p: 'waddle', a: '#27303f', b: '#ffffff', c: '#f5a623' });
  A('chicken', '🐔', 'תרנגול תרנגולת אפרוח ברווז אווז טווס', 'chicken rooster hen chick duck goose turkey', 'תרנגולות', 'chickens', 's', 1.3, 'many', { p: 'waddle', a: '#fbf6ea', b: '#ffffff', c: '#f5a623', comb: '#e23b3b' });
  A('hedgehog', '🦔', 'קיפוד דורבנ', 'hedgehog porcupine', 'קיפודים', 'hedgehogs', 's', 1.2, 'armor', { p: 'quad', a: '#6a5444', b: '#e8d5bb', c: '#2f241c', spikes: 1, tail: 'nub', snout: 1, legs: .5, fat: 1.2 });
  A('rhino', '🦏', 'קרנפ קרנף היפופוטמ', 'rhino hippo', 'קרנפים', 'rhinos', 'h', .95, 'armor charge', { p: 'quad', a: '#7f8791', b: '#a7aeb7', c: '#efe8d8', horn: '#efe8d8', ear: 'rd', tail: 'thin', snout: 1, fat: 1.5 });
  A('deer', '🦌', 'אייל איילה צבי_ה', 'deer reindeer moose elk', 'איילים', 'deer', 'm', 1.55, 'hop', { p: 'quad', a: '#a06a3a', b: '#f0dcc0', c: '#5a3a1e', antler: 1, neck: 1, tail: 'nub', ear: 'pt', snout: 1, legs: 1.3 });
  A('kangaroo', '🦘', 'קנגורו', 'kangaroo', 'קנגורו', 'kangaroos', 'm', 1.4, 'hop', { p: 'rex', a: '#b98552', b: '#ecd5b5', c: '#6b4826', kang: 1 });
  // creepers
  A('spider', '🕷️', 'עכביש טרנטול', 'spider tarantula', 'עכבישים', 'spiders', 's', 1.4, 'web', { p: 'spider', a: '#2b2530', b: '#8e1b2b', c: '#ff4040' });
  A('ant', '🐜', 'נמל נמלה נמלימ חרק חיפושית תיקנ ג\'וק גוק מקק', 'ant beetle bug cockroach insect', 'נמלים', 'ants', 't', 1.35, 'many', { p: 'spider', a: '#5b2a1c', b: '#7d3a26', c: '#1e0e09', six: 1 });
  A('scorpion', '🦂', 'עקרב', 'scorpion', 'עקרבים', 'scorpions', 'm', 1.2, 'web', { p: 'spider', a: '#b0752b', b: '#d79b45', c: '#3d240c', claws: 1, sting: 1 });
  A('crab', '🦀', 'סרטנ סרטן לובסטר', 'crab lobster', 'סרטנים', 'crabs', 'm', 1, 'armor weave', { p: 'spider', a: '#e0482f', b: '#ff8a5c', c: '#7a1c10', claws: 1, crab: 1 });
  A('snake', '🐍', 'נחש פיתונ קוברה', 'snake serpent cobra python viper', 'נחשים', 'snakes', 'm', 1.3, 'weave', { p: 'serpent', a: '#3f8f3a', b: '#e7d36a', c: '#c0392b' });
  A('worm', '🪱', 'תולע תולעת תולעימ זחל', 'worm caterpillar', 'תולעים', 'worms', 'm', .95, 'burrow', { p: 'serpent', a: '#d88a8a', b: '#f2c0b0', c: '#7a2f3a', fat: 1.5, maw: 1 });
  A('snail', '🐌', 'חלזונ חילזונ שבלול', 'snail slug', 'חלזונות', 'snails', 's', .5, 'armor shell', { p: 'blob', a: '#d8c39a', b: '#f0e3c4', c: '#a5673f', snail: 1 });
  // sea
  A('shark', '🦈', 'כריש', 'shark', 'כרישים', 'sharks', 'l', 1.3, 'burrow', { p: 'fish', a: '#5f7488', b: '#eef3f6', c: '#33424f', fin: 1, teeth: 1 });
  A('fish', '🐟', 'דג דגימ דגי פיראנ', 'fish piranha salmon tuna', 'דגים', 'fish', 's', 1.35, 'many', { p: 'fish', a: '#ff8f3c', b: '#fff1dc', c: '#2d6fb5' });
  A('whale', '🐳', 'לוויתנ לויתנ דולפינ', 'whale dolphin orca', 'לווייתנים', 'whales', 'h', .8, 'burrow', { p: 'fish', a: '#3a6ea5', b: '#eaf3fa', c: '#23476d', fat: 1.35 });
  A('octopus', '🐙', 'תמנונ דיונונ קראקנ מדוזה מדוזות', 'octopus squid kraken jellyfish', 'תמנונים', 'octopuses', 'l', .95, 'ink', { p: 'octo', a: '#9b4fb8', b: '#d9a3e8', c: '#4e1f63' });
  A('mermaid', '🧜', 'בת_ימ בתולת_ימ בתולות_ימ סירנ', 'mermaid siren', 'בתולות ים', 'mermaids', 'm', 1.1, 'heal', { p: 'biped', a: '#2fb5a5', b: '#f3cfa8', c: '#e0603a', fishtail: 1, hat: 'hair' });
  // people
  A('knight', '🛡️', 'אביר אבירימ שומר צלבנ', 'knight paladin guard crusader', 'אבירים', 'knights', 'm', .9, 'armor', { p: 'biped', a: '#8c97a8', b: '#c3ccd8', c: '#b3261e', hat: 'helm', weapon: 'sword', shield: 1 });
  A('soldier', '⚔️', 'חייל לוחמ שוטר שוטרימ צבא_של_חיילימ חיילת קומנדו גלדיאטור לגיונ', 'soldier police cop warrior trooper army legion gladiator fighter', 'חיילים', 'soldiers', 's', 1.05, 'many', { p: 'biped', a: '#7a2b25', b: '#e8b98f', c: '#9aa4b2', hat: 'helm', weapon: 'sword' });
  A('ninja', '🥷', 'נינג\'ה נינגה נינגות סמוראי מתנקש', 'ninja samurai assassin', 'נינג\'ות', 'ninjas', 's', 1.6, 'blink', { p: 'biped', a: '#22242e', b: '#e8b98f', c: '#c0392b', hat: 'mask', weapon: 'katana' });
  A('pirate', '🏴‍☠️', 'פיראט שודד_ימ שודדי_ימ', 'pirate buccaneer', 'פיראטים', 'pirates', 'm', 1.1, 'loot', { p: 'biped', a: '#7b2d26', b: '#e8b98f', c: '#1f1a17', hat: 'pirate', weapon: 'sword' });
  A('thief', '🦝', 'גנב גנבימ שודד שודדימ בנדיט ליסטימ דביבונ', 'thief thieves robber bandit burglar raccoon', 'גנבים', 'thieves', 's', 1.45, 'steal', { p: 'biped', a: '#3c4450', b: '#e8b98f', c: '#d8b04a', hat: 'mask', weapon: 'sack' });
  A('goblin', '👺', 'גובלינ שדונ טרול_קטנ', 'goblin kobold gremlin', 'גובלינים', 'goblins', 't', 1.3, 'loot many', { p: 'biped', a: '#7a5a33', b: '#6fae3f', c: '#c9a227', ear: 2, hat: 'none', weapon: 'club', skin: 1 });
  A('dwarf', '🧔', 'גמד גמדימ ננס ננסימ', 'dwarf dwarves gnome gnomes', 'גמדים', 'dwarves', 's', .9, 'armor', { p: 'biped', a: '#8a3b2a', b: '#e3b48c', c: '#aeb8c4', hat: 'helm', weapon: 'axe', beard: 1, fat: 1.25 });
  A('viking', '🪓', 'ויקינג ויקינגי ברברי', 'viking barbarian berserker', 'ויקינגים', 'vikings', 'm', 1, 'charge', { p: 'biped', a: '#3f5f86', b: '#e3b48c', c: '#d8d2bc', hat: 'horned', weapon: 'axe', shield: 1, beard: 1 });
  A('orc', '👹', 'אורק אורקימ אוגר_ענק', 'orc ogre', 'אורקים', 'orcs', 'l', .95, 'charge', { p: 'biped', a: '#5b3b22', b: '#6d9a4a', c: '#8f969f', hat: 'horned', weapon: 'axe', skin: 1, fists: 1 });
  A('giant', '🗿', 'ענק טיטאנ טיטנ טרול קיקלופ', 'giant titan troll cyclops colossus', 'ענקים', 'giants', 'h', .65, 'stomp', { p: 'biped', a: '#7d6a4f', b: '#c49a6c', c: '#4a3b2a', hat: 'none', weapon: 'club', skin: 1, fists: 1, bulky: 1 });
  A('golem', '🪨', 'גולמ גולמימ סלעימ אבנימ', 'golem rock stone boulder', 'גולמים', 'golems', 'l', .65, 'armor split', { p: 'golem', a: '#8a8378', b: '#a59d8f', c: '#ffb347' });
  A('wizard', '🧙', 'קוסמ קוסמימ מכשפ מכשפות אשפ מגיקנ שמאנ', 'wizard witch mage sorcerer warlock magician', 'קוסמים', 'wizards', 's', .95, 'heal', { p: 'biped', a: '#4b3aa0', b: '#f0cfa8', c: '#ffd54a', hat: 'wizard', weapon: 'staff', robe: 1 });
  A('necro', '🧟‍♂️', 'נקרומנסר מעלה_באוב', 'necromancer', 'מעלי באוב', 'necromancers', 'm', .8, 'raise', { p: 'biped', a: '#26213a', b: '#b7c9a0', c: '#7dff5a', hat: 'hood', weapon: 'staff', robe: 1, glow: 1 });
  A('clown', '🤡', 'ליצנ', 'clown jester', 'ליצנים', 'clowns', 'm', 1.15, 'boom weave', { p: 'biped', a: '#f4c430', b: '#ffffff', c: '#e2394f', hat: 'clown' });
  A('chef', '👨‍🍳', 'טבח_ימ שפ שפימ אופה', 'chef cook baker', 'שפים', 'chefs', 'm', 1, '', { p: 'biped', a: '#ffffff', b: '#e8b98f', c: '#d33', hat: 'chef', weapon: 'club' });
  A('grandma', '👵', 'סבתא סבתות סבתו חמות חותנת', 'grandma granny grandmother', 'סבתות', 'grandmas', 's', .8, 'heal', { p: 'biped', a: '#a569bd', b: '#f0cfa8', c: '#e6e6ea', hat: 'bun', weapon: 'staff', robe: 1 });
  A('baby', '👶', 'תינוק תינוקות', 'baby babies toddler', 'תינוקות', 'babies', 't', .9, 'many', { p: 'biped', a: '#9fd8ff', b: '#f6d2b0', c: '#ffffff', hat: 'none', head: 1.6 });
  A('teacher', '👩‍🏫', 'מורה מורות מורימ מנהל בוס_מהעבודה', 'teacher professor', 'מורים', 'teachers', 'm', .9, 'roar', { p: 'biped', a: '#3c5a86', b: '#e8b98f', c: '#5b3a20', hat: 'hair', weapon: 'staff' });
  A('santa', '🎅', 'סנטה סנטימ', 'santa', 'סנטות', 'santas', 'm', 1, 'lay', { p: 'biped', a: '#d42a2a', b: '#f6d2b0', c: '#ffffff', hat: 'santa', weapon: 'sack', beard: 1, fat: 1.3 });
  A('king', '🤴', 'מלכ_רשע נסיכ נסיכה', 'prince princess emperor', 'נסיכים', 'princes', 'm', 1, 'armor', { p: 'biped', a: '#6b3a7a', b: '#f0cfa8', c: '#ffd54a', hat: 'crown', weapon: 'sword', robe: 1 });
  A('robot', '🤖', 'רובוט אנדרואיד סייבורג טרנספורמר', 'robot android cyborg mech droid', 'רובוטים', 'robots', 'm', .95, 'armor', { p: 'golem', a: '#9fb0c3', b: '#5b6b80', c: '#4df0ff', bot: 1 });
  A('alien', '👽', 'חייזר חוצן חוצנ', 'alien martian', 'חייזרים', 'aliens', 's', 1.15, 'blink', { p: 'biped', a: '#5bd17a', b: '#8ff0a4', c: '#101418', hat: 'none', head: 1.55, skin: 1, eyes: 'big' });
  // the dead
  A('skeleton', '💀', 'שלד גולגולת', 'skeleton skull', 'שלדים', 'skeletons', 's', 1.05, 'undead', { p: 'biped', a: '#e9e2cf', b: '#f5f0e2', c: '#6b6455', hat: 'none', weapon: 'sword', skin: 1, bone: 1 });
  A('zombie', '🧟', 'זומבי זומבימ מת_מהלכ מתימ', 'zombie undead corpse', 'זומבים', 'zombies', 'm', .6, 'undead many', { p: 'biped', a: '#4c5b6b', b: '#8fb573', c: '#5a2f2a', hat: 'none', skin: 1, reach: 1 });
  A('ghost', '👻', 'רוח_רפאימ רוחות_רפאימ רפאימ רוחות_רעות רוחות שבח', 'ghost spirit phantom spook wraith', 'רוחות רפאים', 'ghosts', 's', 1.1, 'phase', { p: 'ghost', a: '#eef3ff', b: '#c8d4ff', c: '#1c2036' });
  A('vampire', '🧛', 'ערפד דרקולה', 'vampire dracula', 'ערפדים', 'vampires', 'm', 1.2, 'eat phase', { p: 'biped', a: '#1d1a26', b: '#e9e3ea', c: '#b3122a', hat: 'slick', cape: '#b3122a' });
  A('mummy', '🧻', 'מומיה מומיות פרעה פרעונימ', 'mummy mummies pharaoh', 'מומיות', 'mummies', 'm', .7, 'undead', { p: 'biped', a: '#e3d8b8', b: '#d6c99f', c: '#57c7c0', hat: 'none', skin: 1, reach: 1, wraps: 1 });
  // silly things that walk
  A('slime', '🟢', 'סליימ סלימ ריר ג\'לי גלי ג\'לטינ', 'slime jelly blob goo ooze', 'סליימים', 'slimes', 's', .85, 'split', { p: 'blob', a: '#63d36b', b: '#b8f5a8', c: '#1c5a2a' });
  A('mushroom', '🍄', 'פטרי פטריות פטרייה', 'mushroom shroom fungus', 'פטריות', 'mushrooms', 's', .95, 'lay', { p: 'thing', s: 'mushroom', a: '#d8352f', b: '#fff3df', c: '#ffffff' });
  A('pumpkin', '🎃', 'דלעת דלעות', 'pumpkin', 'דלעות', 'pumpkins', 's', 1, 'boom', { p: 'thing', s: 'pumpkin', a: '#f07c1e', b: '#3c7a2a', c: '#ffdf5a' });
  A('banana', '🍌', 'בננ בננה בננות', 'banana', 'בננות', 'bananas', 's', 1.25, 'weave', { p: 'thing', s: 'banana', a: '#ffd93b', b: '#8a6a1c', c: '#6b4d10' });
  A('tomato', '🍅', 'עגבנ עגבניי תפוח תות אבטיח תפוז לימונ פרי פירות', 'tomato apple strawberry watermelon orange lemon fruit', 'עגבניות', 'tomatoes', 's', 1.15, 'split', { p: 'thing', s: 'ball', a: '#e2382d', b: '#3f9a3a', c: '#7a1410', leaf: 1 });
  A('carrot', '🥕', 'גזר מלפפונ חציל ירק ירקות ברוקולי תירס', 'carrot cucumber eggplant vegetable broccoli corn', 'גזרים', 'carrots', 's', 1.2, 'burrow', { p: 'thing', s: 'carrot', a: '#f58a2a', b: '#3f9a3a', c: '#b85a10' });
  A('pizza', '🍕', 'פיצ פיצה פיצות המבורגר נקניקי שווארמ פלאפל חומוס סושי פסטה ספגטי', 'pizza burger hamburger hotdog falafel taco sushi pasta spaghetti', 'פיצות', 'pizzas', 's', 1.05, 'split', { p: 'thing', s: 'pizza', a: '#f2b84b', b: '#d83a2a', c: '#b87430' });
  A('donut', '🍩', 'סופגני סופגניות דונאט עוג עוגה עוגות עוגיות קאפקייק', 'donut doughnut cake cupcake cookie', 'סופגניות', 'donuts', 's', 1.2, 'many', { p: 'thing', s: 'donut', a: '#ff8ac4', b: '#d79a55', c: '#ffffff' });
  A('candyman', '🍭', 'סוכרי סוכריות ממתק שוקולד גומי גלידה גלידות', 'candy lollipop chocolate gummy sweet icecream', 'סוכריות', 'candies', 's', 1.2, 'split', { p: 'thing', s: 'lolly', a: '#ff5fa8', b: '#ffffff', c: '#8a5cff' });
  A('egg', '🥚', 'ביצ ביצה ביצימ חביתה', 'egg', 'ביצים', 'eggs', 's', .9, 'lay', { p: 'thing', s: 'egg', a: '#fbf3e2', b: '#f0dcb8', c: '#e7b04b' });
  A('snowman', '⛄', 'איש_שלג אנשי_שלג בובת_שלג בובות_שלג', 'snowman snowmen', 'אנשי שלג', 'snowmen', 'm', .8, 'chill', { p: 'thing', s: 'snowman', a: '#ffffff', b: '#f58a2a', c: '#22262e', legs: 0 });
  A('cactus', '🌵', 'קקטוס', 'cactus cacti', 'קקטוסים', 'cacti', 'm', .8, 'armor', { p: 'thing', s: 'cactus', a: '#4f9a4a', b: '#a7d67f', c: '#ff8ac4' });
  A('tree', '🌳', 'עצימ עצ_ענק עצ_מהלכ אילנ', 'tree ent', 'עצים מהלכים', 'walking trees', 'l', .65, 'armor heal', { p: 'thing', s: 'tree', a: '#4f8a3a', b: '#6b4526', c: '#2f5a24' });
  A('flower', '🌻', 'פרח פרחימ חמניי חמניות שושנ צמח צמחימ', 'flower plant sunflower rose tulip', 'פרחים', 'flowers', 's', 1, 'heal', { p: 'thing', s: 'flower', a: '#ffcf33', b: '#3f9a3a', c: '#6b3d12' });
  A('fire1', '🔥', 'להב להבה להבות לפיד', 'flame fireball elemental', 'להבות', 'flames', 's', 1.3, 'fire', { p: 'thing', s: 'flame', a: '#ff6a1f', b: '#ffd23f', c: '#fff3b0', glow: 1, legs: 0 });
  A('bomb', '💣', 'פצצ פצצה פצצות חבלנ טיל מוקש', 'bomb rocket missile sapper', 'פצצות', 'bombs', 's', 1.2, 'boom', { p: 'thing', s: 'bomb', a: '#23252d', b: '#ff8a2a', c: '#d8dbe2' });
  A('cube', '🧊', 'קובי קוביה קוביות לגו', 'cube block lego', 'קוביות', 'cubes', 's', 1, 'split', { p: 'thing', s: 'cube', a: '#5aa9ff', b: '#cfe6ff', c: '#1d3f6e' });
  A('ball', '⚽', 'כדור כדורימ כדורגל כדורסל', 'ball football basketball', 'כדורים', 'balls', 's', 1.5, 'hop', { p: 'thing', s: 'ball', a: '#ffffff', b: '#1d1f26', c: '#1d1f26', legs: 0, roll: 1 });
  A('car', '🚗', 'מכונית מכוניות משאית אוטו רכב_ימ אוטובוס אופנוע טרקטור', 'car truck bus motorcycle tractor', 'מכוניות', 'cars', 'm', 1.75, 'armor', { p: 'car', a: '#e23b3b', b: '#bfe3ff', c: '#1d1f26' });
  A('tank', '🪖', 'טנק טנקימ נגמש', 'tank', 'טנקים', 'tanks', 'l', .7, 'armor fire', { p: 'car', a: '#5f7042', b: '#3f4b2c', c: '#1d1f26', tank: 1 });
  A('house', '🏠', 'בית_מהלכ בתימ_מהלכימ בתימ ארמונ_מהלכ', 'house walkinghouse', 'בתים מהלכים', 'walking houses', 'l', .6, 'lay armor', { p: 'thing', s: 'house', a: '#e8d3a8', b: '#b5452f', c: '#5b3a20' });
  A('phone', '📱', 'טלפונ סמארטפונ מחשב מחשבימ אייפונ', 'phone smartphone computer laptop', 'טלפונים', 'phones', 's', 1.2, 'blink', { p: 'thing', s: 'phone', a: '#1d1f26', b: '#5ad1ff', c: '#ffffff' });
  A('book', '📚', 'ספר_ימ ספרימ מבחנ מבחנימ שיעורי_בית', 'book exam homework', 'ספרים', 'books', 's', 1, 'many', { p: 'thing', s: 'book', a: '#3c5aa8', b: '#fbf6ea', c: '#ffd54a' });
  A('toilet', '🚽', 'אסל אסלה אסלות שירותימ', 'toilet', 'אסלות', 'toilets', 'm', .9, 'lay', { p: 'thing', s: 'toilet', a: '#f7f9fb', b: '#cfd8e0', c: '#5aa9ff' });
  A('sock', '🧦', 'גרב גרביימ נעל נעליימ', 'sock shoe boot', 'גרביים', 'socks', 't', 1.3, 'many', { p: 'thing', s: 'sock', a: '#e2394f', b: '#ffffff', c: '#3c5aa8' });

  // singular names where the first stem is not one; feminine plurals (their powers are said in the feminine)
  const ONE = { bee: 'דבורה', fairy: 'פיה', angel: 'מלאך', bear: 'דוב', cow: 'פר', turtle: 'צב', frog: 'צפרדע', chicken: 'תרנגולת', ant: 'נמלה', worm: 'תולעת', snail: 'חילזון', fish: 'דג', mermaid: 'בתולת ים', phoenix: 'עוף חול', unicorn: 'חד קרן', ufo: 'חללית', orc: 'אורק', giant: 'ענק', wizard: 'קוסם', necro: 'מעלה באוב', grandma: 'סבתא', teacher: 'מורה', santa: 'סנטה', king: 'נסיך רשע', zombie: 'זומבי', ghost: 'רוח רפאים', mummy: 'מומיה', mushroom: 'פטרייה', pumpkin: 'דלעת', banana: 'בננה', tomato: 'עגבנייה', pizza: 'פיצה', donut: 'סופגנייה', candyman: 'סוכרייה', egg: 'ביצה', snowman: 'איש שלג', tree: 'עץ מהלך', fire1: 'להבה', bomb: 'פצצה', cube: 'קובייה', car: 'מכונית', house: 'בית מהלך', toilet: 'אסלה', ninja: 'נינג\'ה', slime: 'סליים', dino: 'דינוזאור', monkey: 'קוף', lion: 'אריה', golem: 'גולם', knight: 'אביר', sheep: 'כבש', book: 'ספר', deer: 'אייל', clown: 'ליצן', thief: 'גנב', goblin: 'גובלין', chef: 'שף', balloon: 'בלון', butterfly: 'פרפר' };
  const FEM = new Set('bee fairy frog chicken cow ant mermaid pumpkin banana tomato pizza donut candyman egg fire1 bomb cube car ufo grandma mummy mushroom toilet ghost'.split(' '));
  const END = { 'כ': 'ך', 'מ': 'ם', 'נ': 'ן', 'פ': 'ף', 'צ': 'ץ' };
  const one = (id, lang) => lang === 'en' ? C[id].en[0] === 'ufo' ? 'UFO' : C[id].en[0].replace(/_/g, ' ') : ONE[id] || C[id].he[0].replace(/[כמנפצ]$/, c => END[c]);
  const fem = s => s.replace(/(\S+)ים(?= |$|,)/, (m, a) => a + 'ות');

  // ---- places (the look of the land, js/83) ----
  const B = {};
  const L = (id, em, he, en, hn, en1, by) => { B[id] = { id, em, he: he.split(' '), en: en.split(' '), hn, en1, by: by.split(' ') }; };
  L('ice', '❄️', 'קרח קפוא כפור שלג שלגי מושלג קור קוטב חורפ קרחונ', 'ice icy frost frozen snow snowy winter arctic glacier polar cold', 'הקרח', 'Ice', 'penguin wolf !snowman');
  L('lava', '🌋', 'לבה לאבה הר_געש געש וולקנ =אש =האש אש_ גיהנומ שאול בוער גפרית מאגמה', 'lava volcano volcanic fire fiery hell inferno magma burning', 'הלבה', 'Lava', 'demon fire1 !dragon');
  L('desert', '🏜️', 'מדבר מדברי חול חולות דיונ דיונות פירמיד מצרימ נגב סהרה', 'desert sand sandy dune dunes sahara pyramid egypt', 'המדבר', 'Desert', 'scorpion mummy !snake');
  L('sea', '🌊', 'ימ =הים =ים אוקיינוס אי איימ =אי חופ נמל גלימ_בימ מצולות אטלנטיס תת_ימי אגמ', 'sea ocean island islands beach underwater atlantis lake harbor', 'הים', 'Sea', 'crab shark !octopus');
  L('forest', '🌲', 'יער יערות חורש חורשה ג\'ונגל גונגל', 'forest woods jungle woodland', 'היער', 'Forest', 'wolf spider !tree');
  L('swamp', '🐸', 'ביצה_טובענית =בביצה ביצות בוצ בוצי רעל רעיל', 'swamp marsh bog mud muddy toxic', 'הביצות', 'Swamp', 'frog slime !crocodile');
  L('grave', '🪦', 'קבר קברות בית_קברות רדופ רדופה מתימ_חיימ =אימה ליל_כל_הקדושימ האלווינ', 'graveyard cemetery haunted tomb halloween spooky horror', 'הצללים', 'Shadows', 'skeleton ghost !necro');
  L('candy', '🍬', 'ממתקימ_ממלכה ארצ_הממתקימ מתוק מתוקה סוכר קצפת עוגה_ענקית', 'candyland sugar candy_land sugary', 'הממתקים', 'Sweets', 'donut candyman !egg');
  L('space', '🪐', 'חלל ירח כוכב כוכבימ גלקסי גלקסיה מאדימ אסטרואיד', 'space moon star stars galaxy mars planet cosmic asteroid', 'החלל', 'Space', 'alien robot !ufo');
  L('crystal', '💎', 'גביש גבישימ קריסטל יהלומ יהלומימ קסומ קסומה קסמ קסמימ', 'crystal crystals diamond gem magic magical enchanted', 'הגבישים', 'Crystals', 'fairy golem !unicorn');
  L('city', '🏙️', 'עיר ערימ כרכ רחוב רחובות מפעל מתכת ברזל תל_אביב ניו_יורק ירושלימ עתיד עתידני', 'city town street factory metal iron steel urban future futuristic', 'הברזל', 'Iron', 'robot car !tank');
  L('sky', '☁️', 'שמימ ענני עננ עננימ רקיע', 'sky heaven cloud clouds heavens', 'העננים', 'Clouds', 'eagle angel !griffin');
  L('autumn', '🍂', 'סתיו סתווי שלכת', 'autumn fall autumnal', 'השלכת', 'Autumn', 'deer fox !bear');
  L('bloom', '🌸', 'אביב פריחה דובדבנ שדה_פרחימ גנ גנימ ורוד_ה יפנ', 'spring blossom garden cherry meadow japan', 'הפריחה', 'Blossom', 'butterfly rabbit !flower');
  L('mount', '⛰️', 'הר הרימ צוק צוקימ מערה מערות קניונ סלעי', 'mountain mountains cliff cave caves canyon rocky', 'ההרים', 'Mountains', 'eagle bear !giant');
  L('farm', '🚜', 'חווה כפר כפרי מושב קיבוצ שדה שדות', 'farm village countryside field', 'הכפר', 'Farm', 'chicken cow !pig');

  // ---- what they do ----
  const T = {}, W = (id, em, he, en, ht, et) => { T[id] = { id, em, he: he.split(' '), en: en.split(' '), ht, et }; };
  W('fly', '🪽', 'עפ עפימ עפות מעופפ טס טסימ טסות מרחפ מכונפ כנפיימ כנפ', 'fly flies flying winged wings soar soaring float floating', 'עפים', 'fly');
  W('steal', '🫳', 'גונב גונבימ גונבות שגונב חוטפ חוטפימ לוקח_ימ בוזז', 'steal steals stealing snatch snatching grab grabbing', 'גונבים מגדלים', 'steal towers');
  W('split', '✂️', 'מתפצל מתחלק מתרבה מתרבימ משתכפל נחצה מתפרק', 'split splits splitting multiply multiplies multiplying divide dividing clone', 'מתפצלים', 'split');
  W('burrow', '🕳️', 'חופר חופרימ מתחפר מתחת_לאדמה תת_קרקעי מנהרה מנהרות', 'dig digs digging burrow burrowing tunnel underground', 'חופרים מתחת לאדמה', 'tunnel');
  W('blink', '✨', 'משתגר טלפורט משגר מדלג_ימ קופצ_בזמנ', 'teleport teleports teleporting blink blinking warp', 'משתגרים', 'teleport');
  W('phase', '🫥', 'בלתי_נראה בלתי_נראימ בלתי_נראית בלתי_נראות שקופ רואה_ואינו_נראה נעלמ נעלמימ', 'invisible transparent vanish vanishing ghostly', 'נעלמים', 'vanish');
  W('heal', '💚', 'מרפא מרפאימ מרפאות רופא מחלימ מתחדש', 'heal heals healing healer regenerate regenerating', 'מרפאים', 'heal');
  W('raise', '⚰️', 'מחייה מחיה מחיימ_מתימ מעירימ_מתימ מקימ_מתימ', 'resurrect resurrecting raise raises raising revive reviving', 'מקימים מתים', 'raise the dead');
  W('boom', '💥', 'מתפוצצ מתפוצצימ מתפוצצות נפצ נפיצ', 'explode explodes exploding explosive kamikaze', 'מתפוצצים', 'explode');
  W('armor', '🛡️', 'משוריינ שריונ ממוגנ מגנ מגינ קשוח חסינ חסינימ', 'armored armoured armor shielded tough ironclad', 'משוריינים', 'armored');
  W('fire', '🔥', 'יורק יורקימ נושפ נושפימ נושפות שורפ שורפימ יורה_אש לוהט', 'breathe breathing breathes spit spits spitting burn burns', 'יורקים אש', 'breathe fire');
  W('chill', '🧊', 'מקפיא מקפיאה מקפיאימ מקפיאות קופא קופאימ קופאות', 'freeze freezes freezing', 'מקפיאים מגדלים', 'freeze towers');
  W('lay', '🥚', 'מטיל מטילה מטילות מוליד משריצ שולח_מיניונימ', 'lay lays laying spawn spawns spawning', 'מטילים ביצים', 'lay eggs');
  W('eat', '😋', 'אוכל אוכלימ אוכלות בולע רעב רעבימ טורפ זולל', 'eat eats eating devour devouring hungry swallow', 'אוכלים חברים', 'eat friends');
  W('grow', '📈', 'גדל גדלימ גדלות מתנפח', 'grow grows growing', 'גדלים בדרך', 'grow');
  W('hop', '🦘', 'קופצ קופצימ קופצות מקפצ מדלג', 'jump jumps jumping hop hopping leap leaping bouncing', 'קופצים', 'jump');
  W('weave', '💃', 'רוקד רוקדימ רוקדות שיכור מזגזג משתולל', 'dance dances dancing drunk zigzag crazy', 'מתחמקים', 'dodge');
  W('web', '🕸️', 'קורימ רשת רשתות ארסי ארסימ', 'web webs venom venomous poison poisonous', 'מאטים מגדלים', 'slow towers');
  W('fast', '💨', 'מהיר מהירה זריז בזק טורבו דוהר', 'fast quick speedy swift rapid turbo', 'מהירים', 'fast');
  W('slow', '🐌', 'איטי איטימ איטית עצל', 'slow lazy sluggish', 'איטיים', 'slow');
  W('big', '🏔️', 'ענקי ענקית ענקיימ ענקיות גדול גדולימ גדולה עצומ עצומימ מפלצתי', 'huge giant big enormous massive gigantic colossal', 'ענקיים', 'huge');
  W('tiny', '🔬', 'קטנ קטנימ קטנה קטנטנ זעיר זעירימ פיצי מיני ננס', 'small tiny little mini miniature micro', 'קטנטנים', 'tiny');
  W('many', '♾️', 'המונ המוני נחיל אלפ אלפי אלפימ מאות מיליונ מיליוני צבא אינסופ להקת להקה עדר', 'many horde swarm thousands hundreds millions army endless lots herd pack', 'המונים', 'a horde');
  W('strong', '💪', 'חזק חזקימ בלתי_מנוצח אכזרי אימתני', 'strong mighty powerful fierce', 'חזקים', 'mighty');

  const ROADS = { bridge: ['גשר גשרימ', 'bridge bridges'], maze: ['מבוכ לבירינת ספירלה מסתובב', 'maze labyrinth spiral'], river: ['נהר נחל', 'river stream'], straight: ['ישר קצר', 'straight short'], winding: ['מתפתל ארוכ נחש_דרכ', 'winding long twisty'] };
  const SKY = { night: ['🌙', 'לילה ליל חושכ חשוכ אפל אפלה חצות', 'night dark darkness midnight', 'לילה', 'night'], dusk: ['🌇', 'שקיעה זריחה בינ_ערביימ', 'sunset sunrise dusk dawn', 'שקיעה', 'sunset'], storm: ['⛈️', 'סערה סערת סופה סופת ברקימ ברק רעמימ', 'storm stormy thunder lightning tempest', 'סערה', 'storm'], rain: ['🌧️', 'גשמ גשומ מבול', 'rain rainy', 'גשם', 'rain'], fog: ['🌫️', 'ערפל ערפילי', 'fog foggy mist misty', 'ערפל', 'fog'], rainbow: ['🌈', 'קשת_בעננ צבעוני צבעונית', 'rainbow colorful colourful', 'קשת בענן', 'rainbow'] };
  const HUES = { red: ['אדומ אדומה', 'red', '#d8322b'], blue: ['כחול כחולה', 'blue', '#2f6fe0'], green: ['ירוק ירוקה', 'green', '#3fae49'], purple: ['סגול סגולה', 'purple violet', '#8b45d6'], pink: ['ורוד ורודה', 'pink', '#ff7ac0'], gold: ['זהב זהוב מוזהב', 'gold golden', '#f2b92c'], black: ['שחור שחורה', 'black', '#26262e'], white: ['לבנ לבנה', 'white', '#f4f4f0'], orange: ['כתומ כתומה', 'orange_', '#f5862a'], silver: ['כספ כסופ', 'silver', '#b9c4d0'] };
  const LEVEL = { easy: ['קל קלה רגוע', 'easy calm relaxed peaceful'], hard: ['קשה קשוח_קרב', 'hard difficult'], insane: ['סיוט בלתי_אפשרי מטורפ', 'nightmare impossible insane'] };
  const PLACE = { 'ממלכת': ['ממלכה ממלכת', 'kingdom realm', 'Kingdom'], 'טירת': ['טירה טירת ארמונ מבצר מצודה מצודת', 'castle fortress palace citadel', 'Castle'], 'ארץ': ['ארצ', 'land country', 'Land'], 'עולם': ['עולמ', 'world', 'World'], 'מערת': ['מערה מערת', 'cave', 'Cave'], 'מגדל': ['מגדל_בודד', 'towerland', 'Tower'] };
  const SIDES = [[4, /מכל (ה)?(צד|כיוו|עבר)|מכל מקום|(from )?(all|every|four) (sides|directions|direction|side)|everywhere|מארבע/], [3, /משלוש|שלוש(ה)? (צד|כיוו)|three (sides|directions)|3 (sides|צד|כיוו)/], [2, /משני |שני (ה)?(צד|כיוו)|(two|both|2) (sides|directions|roads|gates)|2 (צד|כיוו)|משתי|שתי (דרכ|כניס)/]];
  // words that carry no meaning for a battle: read, and not reported as unknown
  const SKIP = new Set('עמ של את אל על יש אינ בלי מתוכ תוכ בתוכ ליד כל כול גמ או אבל כי אז הוא היא המ הנ זה זאת אלה שלי שלכ אחד אחת בא באה באימ באות מגיע מגיעימ מגיעה תוקפ תוקפימ תוקפות שמ שמה ש ה ו ב ל מ כ מאוד ממש קצת הרבה וגמ רק עוד כמו לפני אחרי ביניהמ מלא מלאה חי חיימ גרימ גר נמצא שבה שבו שיש בה בו להמ לו לה אני רוצה קרב משחק מגדל מגדלימ המגדלימ צד צדדימ כיוונ כיוונימ מהצד בראשות בהנהגת מנהיג ראש שלטונ שולט מוביל בוס מלכ מלכה מלכת רודפת רודפות אחריי אחרינו אותי אותנו שרודפת שלנו שלהמ כולמ וגמ הולכ הולכימ הולכות רצ רצימ רצות לבושימ רשע רשעימ רשעה מפחיד מפחידה מפחידימ חמוד חמודה חמודימ יפה מפלצ מפלצת מפלצות יצור יצורימ אויב אויבימ דברימ חיה חיות מלחמה במלחמה מתחת משוגע משוגעימ משוגעת משוגעות אחד_אחד שזורק שזורקימ זורקימ שרודפ רודפ רודפימ נלחמ נלחמימ לוחמת אחרי_ב the a an of with and or in on at to from by is are that which who where it its my me i want there their they them very lots battle game tower towers side sides direction directions attack attacks attacking attacked come comes coming full has have having lives living led leader boss king queen monster monsters creature creatures enemy enemies be into under over near some all every both your our led ruled evil scary cute pretty walking running chasing angry bad wild vs versus other each crazy war headed headedd'.split(' '));

  // ---- text -> plain tokens ----
  const FIN = { 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' };
  const norm = s => s.toLowerCase().replace(/[\u0591-\u05C7\u200e\u200f]/g, '').replace(/[״"“”]/g, '').replace(/[’׳`]/g, "'").replace(/[ךםןףץ]/g, c => FIN[c]).replace(/[^\p{L}\p{N}'\s]/gu, ' ').replace(/[-–—]/g, ' ').replace(/\s+/g, ' ').trim();
  const SUF = ['', 'ימ', 'ות', 'ה', 'ת', 'י', 'יה', 'ית', 'יות', 'יימ', 'ונ', 'ונימ', 'ונת', 'תי', 'ו', 'ינ', 'יי', 'ייה', 'ניות', 'נית', 'יה'], SUFE = ['', 's', 'es', "'s", 'ish', 'y'];
  const PRE = ['', 'ה', 'ו', 'ב', 'ל', 'מ', 'ש', 'כ', 'וה', 'שה', 'מה', 'בה', 'כש', 'וב', 'ול', 'ומ', 'וש', 'לה', 'שב', 'שמ', 'ושה'];
  const heb = s => /[א-ת]/.test(s);
  // index: normalized word -> [kind, id, weight]; stems are expanded with their endings once
  let IDX = null, PHR = null;
  function index() {
    if (IDX) return; IDX = new Map(); PHR = []; let pass = 0;
    const put = (w, kind, id) => { if (!IDX.has(w)) IDX.set(w, { kind, id }); };
    const add = (kind, id, he, en) => {
      for (let s of he) { if (!s) continue; if (s.endsWith('_')) s = s.slice(0, -1); const exact = s[0] === '='; s = norm(s.replace('=', '').replace(/_/g, ' ')); if (s.includes(' ')) { if (pass) PHR.push([s, kind, id]); continue; }
        if (!pass) { put(s, kind, id); continue; } if (!exact) { const st = s.replace(/(ימ|ות)$/, ''); for (const x of SUF) { put(s + x, kind, id); if (st.length > 2) put(st + x, kind, id); } if (/ה$/.test(s) && s.length > 4) for (const x of SUF) put(s.slice(0, -1) + x, kind, id); } }
      for (let s of en) { if (!s) continue; s = s.replace(/_$/, '').replace(/_/g, ' '); if (s.includes(' ')) { if (pass) PHR.push([s, kind, id]); continue; } if (!pass) { put(s, kind, id); continue; } for (const x of SUFE) put(s + x, kind, id); }
    };
    for (pass = 0; pass < 2; pass++) {                       // words exactly as listed first (ביצות = swamps), their endings second (ביצ + ות = eggs)
    for (const k in SKY) add('sky', k, SKY[k][1].split(' '), SKY[k][2].split(' '));
    for (const k in LEVEL) add('level', k, LEVEL[k][0].split(' '), LEVEL[k][1].split(' '));
    for (const k in PLACE) add('place', k, PLACE[k][0].split(' '), PLACE[k][1].split(' '));
    for (const k in T) add('power', k, T[k].he, T[k].en);
    for (const k in C) add('foe', k, C[k].he, C[k].en);
    for (const k in B) add('land', k, B[k].he, B[k].en);
    for (const k in ROADS) add('road', k, ROADS[k][0].split(' '), ROADS[k][1].split(' '));
    for (const k in HUES) add('hue', k, HUES[k][0].split(' '), HUES[k][1].split(' '));
    }
    PHR.sort((a, b) => b[0].length - a[0].length);
  }
  const EMO = () => { const m = []; for (const k in C) if (k !== 'cube' && k !== 'fire1') m.push([C[k].em, 'foe', k]); for (const k in B) m.push([B[k].em, 'land', k]); for (const k in SKY) m.push([SKY[k][0], 'sky', k]); m.push(['🔥', 'land', 'lava'], ['🧊', 'land', 'ice'], ['🐲', 'foe', 'dragon'], ['🏝️', 'land', 'sea'], ['🌕', 'land', 'space'], ['🐈', 'foe', 'cat'], ['🐕', 'foe', 'dog'], ['💩', 'foe', 'toilet'], ['⚡', 'sky', 'storm']); return m.sort((a, b) => b[0].length - a[0].length); };
  const NUM = { 'שני': 2, 'שתי': 2, 'שניימ': 2, 'שלושה': 3, 'שלוש': 3, 'ארבעה': 4, 'ארבע': 4, 'חמישה': 5, 'חמש': 5, 'שישה': 6, 'שבעה': 7, 'עשרה': 10, 'עשר': 10, 'מאה': 100, 'אלפ': 1000, 'two': 2, 'three': 3, 'four': 4, 'five': 5, 'six': 6, 'seven': 7, 'ten': 10, 'hundred': 100, 'thousand': 1000 };
  function look(w) {
    if (IDX.has(w)) return { ...IDX.get(w), w };
    if (!heb(w)) return null;
    if (SKIP.has(w)) return null;
    for (const p of PRE) if (p && w.startsWith(p) && w.length - p.length >= 2) { const r = w.slice(p.length); if (IDX.has(r)) { const h = IDX.get(r); if (r.length > 2 || /^(land)$/.test(h.kind) || ['פיל', 'דג', 'צב', 'שד', 'פר', 'דב'].includes(r)) return { ...h, w, pre: p }; } }
    return null;
  }
  const skip = w => SKIP.has(w) || (heb(w) && PRE.some(p => p && w.startsWith(p) && w.length - p.length >= 2 && SKIP.has(w.slice(p.length)))) || /^\d+$/.test(w) || NUM[w] !== undefined;
  const near = (a, b) => { if (Math.abs(a.length - b.length) > 1) return false; let i = 0, j = 0, d = 0; while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (++d > 1) return false; if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; } } return d + (a.length - i) + (b.length - j) <= 1; };
  // one wrong letter in a long word is a typo: "דרקונימם", "dragn"
  function typo(w) { if (w.length < 6) return null; const t = PRE.filter(p => !p || (heb(w) && p.length === 1 && w.startsWith(p))).map(p => w.slice(p.length)).filter(x => x.length >= 6); for (const [k, h] of IDX) if (k.length >= 6 && (h.kind === 'foe' || h.kind === 'land') && t.some(x => x[0] === k[0] && near(x, k))) return { ...h, w, typo: k }; return null; }

  // ---- the reader ----
  // returns { foes: [{ id, powers: [], hue, n }], boss, lands, sides, sky, road, level, place, unknown: [], known: [] , lang }
  function read(text) {
    index();
    const raw = String(text || '').slice(0, 140), out = { foes: [], boss: null, lands: [], sides: 0, sky: null, road: null, level: null, place: null, hue: null, unknown: [], known: [], lang: heb(raw) || !/[a-z]/i.test(raw) ? 'he' : 'en' };
    let s = raw; for (const [e, kind, id] of EMO()) { if (s.includes(e)) s = s.split(e).join(` zz${kind}${id} `); }
    s = ' ' + norm(s) + ' ';
    for (const [n, re] of SIDES) if (re.test(s)) { out.sides = Math.max(out.sides, n); }
    if (out.sides) s = s.replace(/(משני|משתי|משלושה|משלוש|מארבעה|מכל) (ה)?(צדדימ|כיוונימ|צד|כיוונ|עבר|דרכימ|כניסות)/g, ' ').replace(/(from )?(both|two|three|all|every|four) (sides|directions|direction|side|roads|gates)/g, ' ');
    const sky = /מהשמיי?מ|מנ השמיי?מ|from the sky|from above|מלמעלה/.test(s), dig = /מתחת לאדמה|מתחת לקרקע|from below|underground/.test(s);
    s = s.replace(/מהשמיי?מ|מנ השמיי?מ|from the sky|from above|מלמעלה/g, ' ');
    const led = /(בראשות|בהנהגת|בפיקוד|led by|ruled by|boss is|הבוס הוא|והבוס|המלכ הוא|המלכה היא|ובראשמ) /.exec(s), ledAt = led ? led.index + led[0].length : -1;
    for (const [p, kind, id] of PHR) { let i; while ((i = s.search(new RegExp(`(?<= )([והבלמשכ]{0,2})${p}(?= )`))) >= 0) { const m = new RegExp(`(?<= )([והבלמשכ]{0,2})${p}(?= )`).exec(s); s = s.slice(0, i) + ` zz${kind}${id}`.padEnd(m[0].length, ' ').slice(0, Math.max(m[0].length, `zz${kind}${id}`.length + 1)) + s.slice(i + m[0].length); } }
    const toks = []; for (const m of s.matchAll(/\S+/g)) {
      const w = m[0]; let h = null;
      const z = /^zz(foe|land|sky|power|road|level|place|hue)([a-z0-9]+|[א-ת]+)$/.exec(w); if (z) h = { kind: z[1], id: z[2], w };
      else { const n = /^\d+$/.test(w) ? +w : NUM[w]; h = n ? { kind: 'num', n, w } : look(w) || (skip(w) ? { kind: 'skip', w } : typo(w) || { kind: 'unk', w }); }
      h.at = m.index; toks.push(h);
    }
    const en = out.lang === 'en'; let neg = false, last = null, pend = { powers: [], hue: null, n: 0 }, kingOf = false;
    const addFoe = (id, t) => { const f = { id, powers: [], hue: null, n: 0, lead: kingOf || (ledAt >= 0 && t.at >= ledAt) }; out.foes.push(f); f.pl = heb(t.w) ? /(ימ|ות|ייכ|ינ)$/.test(t.w) : /^zz/.test(t.w) || /(s|mice|men|sheep|fish|wolves)$/.test(t.w); f.powers.push(...pend.powers); f.hue = pend.hue; f.n = pend.n; pend = { powers: [], hue: null, n: 0 }; kingOf = false; return f; };
    toks.forEach((t, i) => {
      const nx = toks[i + 1], nextFoe = nx && nx.kind === 'foe' || (nx && (nx.kind === 'power' || nx.kind === 'hue' || nx.kind === 'num' || nx.kind === 'land') && toks[i + 2] && toks[i + 2].kind === 'foe');
      if (/^(בלי|ללא|without|no|not|אינ)$/.test(t.w)) { neg = true; return; }
      if (t.kind === 'skip') { if (/^(ה|ו)?(מלכ|מלכת|מלכה|בוס)$/.test(t.w) || /^(king|queen|boss|leader)$/.test(t.w)) { if (nx && (nx.kind === 'foe' || (nx.kind === 'skip' && toks[i + 2] && toks[i + 2].kind === 'foe'))) kingOf = true; else if (en && last && toks[i - 1] === last.t) last.f.lead = true; } return; }
      if (neg && t.kind !== 'unk') { neg = false; return; } neg = false;
      if (t.kind === 'num') { if (t.n > 1) pend.n = t.n; return; }
      let pv = i - 1; while (pv >= 0 && /^(אחד|אחת|מאוד|ממש|מאד)$/.test(toks[pv].w)) pv--;
      if (t.kind === 'foe' && t.id === 'giant' && !en && last && toks[pv] && (toks[pv] === last.t || toks[pv].kind === 'power' || toks[pv].kind === 'hue') && !/^ו/.test(t.w)) { last.f.powers.push('big'); return; }
      if (t.kind === 'foe') { const same = out.foes.find(f => f.id === t.id); if (same) { same.again = (same.again || 1) + 1; same.lead = same.lead || kingOf; if (pend.n) same.n = pend.n; same.powers.push(...pend.powers); pend = { powers: [], hue: null, n: 0 }; kingOf = false; last = { f: same, t }; } else { const f = addFoe(t.id, t); last = { f, t }; } }
      else if (t.kind === 'power') {
        if (en) { if (nextFoe) pend.powers.push(t.id); else if (last) last.f.powers.push(t.id); else pend.powers.push(t.id); }
        else if (t.id === 'many' && nextFoe) pend.powers.push(t.id);
        else if (last) last.f.powers.push(t.id); else pend.powers.push(t.id);
      }
      else if (t.kind === 'hue') { if (en ? nextFoe : false) pend.hue = t.id; else if (last && toks[i - 1] && (toks[i - 1] === last.t || toks[i - 1].kind === 'power')) last.f.hue = t.id; else out.hue = t.id; }
      else if (t.kind === 'land') {                                       // "ice dragons", "דרקוני קרח": the element sticks to the creature too
        const mine = en ? nextFoe && nx.kind === 'foe' ? 'next' : null : last && toks[i - 1] === last.t && !t.pre && !/^zz/.test(t.w) ? 'last' : null;
        if (mine && ['ice', 'lava', 'crystal', 'city', 'candy', 'swamp', 'grave', 'space'].includes(t.id)) { const hue = { ice: 'ice', lava: 'ember', crystal: 'gem', city: 'iron', candy: 'pink', swamp: 'toxic', grave: 'pale', space: 'cosmic' }[t.id]; if (mine === 'next') pend.hue = hue; else last.f.hue = hue; if (!out.soft) out.soft = t.id; }
        else if (t.id === 'lava' && last && last.f.powers.includes('fire')) { /* "יורק אש" */ }
        else if (!out.lands.includes(t.id)) out.lands.push(t.id);
      }
      else if (t.kind === 'sky') out.sky = out.sky || t.id; else if (t.kind === 'road') out.road = out.road || t.id; else if (t.kind === 'level') out.level = t.id; else if (t.kind === 'place') out.place = out.place || t.id;
      else if (t.kind === 'unk' && t.w.length > 1 && !out.unknown.includes(t.w)) out.unknown.push(t.w);
    });
    if (pend.powers.length || pend.hue) { if (last) { last.f.powers.push(...pend.powers); last.f.hue = last.f.hue || pend.hue; } else { out.loose = pend.powers; } }
    if (sky && out.foes.length) { if (!out.foes.some(f => f.powers.includes('fly') || C[f.id].powers.includes('fly'))) out.foes[0].powers.push('fly'); } if (dig && out.foes.length) out.foes[out.foes.length - 1].powers.push('burrow');
    if (!out.lands.length && out.soft) out.lands.push(out.soft);
    out.unknown = out.unknown.map(w => { const m = raw.split(/\s+/).find(r => norm(r) === w); return m ? m.replace(/[.,!?"״]/g, '') : w; });
    out.understood = out.foes.length + out.lands.length + (out.sides ? 1 : 0) + (out.sky ? 1 : 0) + (out.road ? 1 : 0) + (out.level ? 1 : 0) + (out.hue ? 1 : 0) + (out.loose ? out.loose.length : 0);
    return out;
  }

  // ---- recipe: the whole battle in a short string of our own words ----
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; return h >>> 0; };
  const rng = seed => { let a = seed >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const uniq = a => [...new Set(a)];
  const HUEIDS = Object.keys(HUES).concat(['ice', 'ember', 'gem', 'iron', 'toxic', 'pale', 'cosmic']);
  function cook(r, text) {
    const rnd = rng(hash(norm(String(text || '')) || 'kingdom')), pick = a => a[Math.floor(rnd() * a.length)], drew = [];
    const lands = r.lands.slice(0, 2); if (!lands.length) { lands.push(home(r.foes, pick)); drew.push('land'); }
    let foes = r.foes.slice(0, 4).map(f => ({ id: f.id, powers: uniq(f.powers).slice(0, 4), hue: f.hue, n: f.n, lead: f.lead, pl: f.pl }));
    for (const f of foes) if (f.id === 'dragon' && !f.hue) f.hue = { ice: 'ice', crystal: 'gem', space: 'cosmic', swamp: 'toxic', grave: 'pale', candy: 'pink' }[lands[0]] || null;   // a dragon takes after its land
    const by = B[lands[0]].by;
    if (!foes.length) { foes = by.filter(x => x[0] !== '!').map(id => ({ id, powers: [], hue: null, n: 0 })); foes.push({ id: by.find(x => x[0] === '!').slice(1), powers: [], hue: null, n: 0, lead: true }); if (r.loose) foes[0].powers.push(...r.loose); drew.push('foes'); }
    // who leads: the one the player named as leader, else a lone "one big X", else the biggest creature
    const SZ = { t: 0, s: 1, m: 2, l: 3, h: 4 }, w = f => SZ[C[f.id].size] + (f.powers.includes('big') ? 3 : 0) - (f.powers.includes('tiny') ? 3 : 0) - (f.powers.includes('many') ? 2 : 0);
    const big = a => a.slice().sort((x, y) => w(y) - w(x))[0], ones = foes.filter(f => !f.pl && !(f.n > 1)), lead = foes.find(f => f.lead) || (foes.length > 1 && ones.length && ones.length < foes.length ? big(ones) : null), top = lead || big(foes);   // "skeletons and a witch": the witch leads; "cats and dogs": both march and the bigger one wears the crown
    const boss = { ...top }, soloBoss = lead && foes.length > 1;
    let units = soloBoss ? foes.filter(f => f !== lead) : foes.slice();
    return { lands, sky: r.sky, sides: r.sides || 1, road: r.road, level: r.level, hue: r.hue, place: r.place, units, boss, v: Math.floor(rnd() * 1296), drew, lang: r.lang };
  }
  const HOME = { dragon: 'lava', penguin: 'ice', snowman: 'ice', shark: 'sea', fish: 'sea', whale: 'sea', octopus: 'sea', crab: 'sea', mermaid: 'sea', pirate: 'sea', scorpion: 'desert', mummy: 'desert', snake: 'desert', cactus: 'desert', lion: 'desert', elephant: 'desert', skeleton: 'grave', zombie: 'grave', ghost: 'grave', vampire: 'grave', necro: 'grave', pumpkin: 'autumn', bat: 'grave', alien: 'space', ufo: 'space', robot: 'city', car: 'city', tank: 'city', phone: 'city', plane: 'sky', angel: 'sky', eagle: 'mount', griffin: 'sky', giant: 'mount', golem: 'mount', donut: 'candy', candyman: 'candy', pizza: 'candy', egg: 'farm', clown: 'candy', santa: 'ice', fairy: 'crystal', unicorn: 'crystal', wizard: 'crystal', butterfly: 'bloom', bee: 'bloom', flower: 'bloom', rabbit: 'bloom', chicken: 'farm', cow: 'farm', pig: 'farm', sheep: 'farm', horse: 'farm', demon: 'lava', fire1: 'lava', phoenix: 'lava', slime: 'swamp', frog: 'swamp', crocodile: 'swamp', spider: 'forest', wolf: 'forest', bear: 'forest', tree: 'forest', monkey: 'forest', mushroom: 'forest', fox: 'autumn', deer: 'autumn', ninja: 'bloom', dino: 'swamp', orc: 'mount', grandma: 'farm', tiger: 'forest', parrot: 'sea', toilet: 'city', book: 'city' };
  function home(foes, pick) { for (const f of foes) if (HOME[f.id]) return HOME[f.id]; return pick(Object.keys(B)); }

  const foeStr = f => f.id + uniq(f.powers).map(p => '+' + p).join('') + (f.hue ? '@' + f.hue : '') + (f.n > 1 ? '*' + Math.min(999, f.n) : '');
  const foeOf = s => { const m = /^([a-z0-9]+)((?:\+[a-z]+)*)(?:@([a-z]+))?(?:\*(\d{1,3}))?$/.exec(s); if (!m || !C[m[1]]) return null; return { id: m[1], powers: uniq(m[2].split('+').filter(p => T[p])).slice(0, 4), hue: HUEIDS.includes(m[3]) ? m[3] : null, n: +(m[4] || 0) }; };
  const str = k => [k.lands.join('.'), [k.sky, k.road, k.level, k.hue].filter(Boolean).join('.') || '-', String(k.sides), k.units.map(foeStr).join(',') || '-', foeStr(k.boss), Object.keys(PLACE).indexOf(k.place), k.v.toString(36)].join('~');
  function parse(s) {
    const p = String(s || '').slice(0, 260).split('~'); if (p.length !== 7) return null;
    const lands = p[0].split('.').filter(x => B[x]).slice(0, 2), ex = p[1].split('.'), units = p[3].split(',').map(foeOf).filter(Boolean).slice(0, 4), boss = foeOf(p[4]); if (!lands.length || !boss) return null;
    return { lands, sky: ex.find(x => SKY[x]) || null, road: ex.find(x => ROADS[x]) || null, level: ex.find(x => LEVEL[x]) || null, hue: ex.find(x => HUES[x]) || null, sides: Math.max(1, Math.min(4, +p[2] || 1)), units, boss, place: Object.keys(PLACE)[+p[5]] || null, v: Math.min(1295, parseInt(p[6], 36) || 0), drew: [] };
  }

  // ---- names and words for the screen ----
  const con = s => s.replace(/ים מהלכים$/, 'ים').replace(/ים$/, 'י');                      // דרקונים -> דרקוני
  function name(k, lang = 'he') {
    const rnd = rng(hash(str(k))), pick = a => a[Math.floor(rnd() * a.length)], star = C[(k.units[0] || k.boss).id], b = C[k.boss.id], l = B[k.lands[0]];
    if (lang === 'en') { const pl = k.place ? PLACE[k.place][2] : pick(['Kingdom', 'Crown', 'Gate', 'Realm']), cap = x => x.replace(/\b\w/g, c => c.toUpperCase()); return pick([`${l.en1} ${pl} of the ${cap(star.ep)}`, `The ${cap(star.ep)} of ${l.en1}`, `${l.en1} ${pl} of the ${cap(b.ep)}`]); }
    const pl = k.place || pick(['ממלכת', 'כתר', 'שער', 'ארץ']), two = / /.test(star.hp);
    return pick(two ? [`${pl} ${star.hp}`, `${pl} ${l.hn}`] : [`${con(star.hp)} ${l.hn}`, `${pl} ה${star.hp}`, `${pl} ${con(star.hp)} ${l.hn}`]);
  }
  const powersOf = f => { const own = C[f.id].powers, p = uniq(own.concat(f.powers)); return p.filter(x => !(x === 'many' && (f.n > 0 && f.n < 20)) && !(x === 'slow' && f.powers.includes('fast')) && !(x === 'fire' && ['ice', 'pale'].includes(f.hue)) ).concat(['ice', 'pale'].includes(f.hue) && p.includes('fire') ? ['chill'] : []); };
  function tell(f, lang = 'he') { const c = C[f.id], sh = f.powers.filter(p => T[p] && p !== 'many').slice(0, 2).map(p => lang === 'en' ? T[p].et : FEM.has(f.id) ? fem(T[p].ht) : T[p].ht); return { em: c.em, name: lang === 'en' ? c.ep : c.hp, does: sh.join(lang === 'en' ? ', ' : ', ') }; }
  // one creature, the boss: "עף", or "עפה" for a banana
  const ONE_DOES = { fly: ['עף', 'עפה'], steal: ['גונב מגדלים', 'גונבת מגדלים'], split: ['מתפצל', 'מתפצלת'], burrow: ['חופר מתחת לאדמה', 'חופרת מתחת לאדמה'], blink: ['משתגר', 'משתגרת'], phase: ['נעלם', 'נעלמת'], heal: ['מרפא', 'מרפאה'], raise: ['מקים מתים', 'מקימה מתים'], boom: ['מתפוצץ', 'מתפוצצת'], armor: ['משוריין', 'משוריינת'], fire: ['יורק אש', 'יורקת אש'], chill: ['מקפיא מגדלים', 'מקפיאה מגדלים'], lay: ['מטיל ביצים', 'מטילה ביצים'], eat: ['אוכל חברים', 'אוכלת חברים'], grow: ['גדל בדרך', 'גדלה בדרך'], hop: ['קופץ', 'קופצת'], weave: ['מתחמק', 'מתחמקת'], web: ['מאט מגדלים', 'מאטה מגדלים'], fast: ['מהיר', 'מהירה'], slow: ['איטי', 'איטית'], big: ['ענק', 'ענקית'], tiny: ['קטנטן', 'קטנטנה'], strong: ['חזק', 'חזקה'] };
  function does1(f) { const n = one(f.id), w = n.split(' ')[0], fm = /(ה|ת)$/.test(w) && !/^(אריה|חוזה)$/.test(w) ? 1 : 0; return f.powers.filter(p => ONE_DOES[p]).slice(0, 2).map(p => ONE_DOES[p][fm]).join(', '); }
  // the lines "what I understood", for the writing screen and the intro card
  function chips(k, r) {
    const en = (r && r.lang) === 'en', o = [], drew = k.drew || [];
    k.lands.forEach(l => o.push({ em: B[l].em, t: en ? B[l].en1 : B[l].hn, auto: drew.includes('land') }));
    const seen = new Set(); k.units.concat([k.boss]).forEach((f, i) => { const d = tell(f, en ? 'en' : 'he'), last = i === k.units.length; if (seen.has(f.id) && !last) return; if (last && seen.has(f.id)) return; seen.add(f.id); o.push({ em: d.em, t: (last ? (en ? 'boss: ' : 'בוס: ') + one(f.id, en ? 'en' : 'he') : d.name) + ((last && !en ? does1(f) : d.does) ? ` (${last && !en ? does1(f) : d.does})` : ''), boss: last, auto: drew.includes('foes') }); });
    if (k.sides > 1) o.push({ em: '🚪', t: en ? (k.sides === 4 ? 'from every side' : `${k.sides} gates`) : k.sides === 4 ? 'מכל הצדדים' : k.sides === 3 ? 'משלושה צדדים' : 'משני צדדים' });
    if (k.sky) o.push({ em: SKY[k.sky][0], t: SKY[k.sky][en ? 4 : 3] });
    if (k.road) o.push({ em: '🛤️', t: { bridge: ['גשר', 'bridge'], maze: ['מבוך', 'maze'], river: ['נהר', 'river'], straight: ['דרך קצרה', 'short road'], winding: ['דרך ארוכה', 'long road'] }[k.road][en ? 1 : 0] });
    if (k.level) o.push({ em: '🎚️', t: { easy: ['קל', 'easy'], hard: ['קשה', 'hard'], insane: ['סיוט', 'nightmare'] }[k.level][en ? 1 : 0] });
    return o;
  }
  // rude words: a friend's link that has one shows only the generated name, never the sentence (the list is short and misses a lot)
  const RUDE = /(זונ|שרמוט|כוס ?אמ|מניאק|בנ ?זונה|הומו|קוקסינל|זינ|לזיינ|חרא|נאצי|היטלר|fuck|shit|bitch|cunt|nigg|fag|whore|slut|dick|porn|sex|סקס|פורנו|hitler|nazi|rape|אונס)/;
  const rude = t => RUDE.test(norm(String(t || '')));
  return { C, B, T, SKY, HUES, one, read, cook, str, parse, name, chips, tell, does1, powersOf, rude, norm, hash, rng, make(text) { const r = read(text), k = cook(r, text); return { read: r, k, recipe: str(k) }; } };
})();
