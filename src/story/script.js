// src/story/script.js — the illustrated story between the levels (narration and dialogue), in playing order.
// A sequence: { id, card?: { no, name, en }, music, beats: [{ img, cam, fx, grade, hold, lines: [{ who?, text }] }] }
//   cam    Ken Burns move: in | out | left | right | up | down | still
//   fx     atmosphere drawn over the picture (fx.js): motes fog rain snow embers fireflies leaves feathers smoke sparks
//          shafts glow pulse lightning
//   grade  vignette | dark | cold | warm | green | purple | gold
//   who    a key of CAST (omitted = narration)
// Sequences that depend on what the player did are functions of the save state `s` (s.flags.*).

const coldGlow = { type: 'glow', x: 0.6, y: 0.46, r: 0.36, color: [150, 196, 255], a: 0.26 };
const warmGlow = { type: 'glow', x: 0.5, y: 0.55, r: 0.4, color: [255, 206, 140], a: 0.2 };
const goldGlow = { type: 'glow', x: 0.5, y: 0.52, r: 0.42, color: [255, 222, 140], a: 0.3 };
const fireGlow = { type: 'glow', x: 0.5, y: 0.74, r: 0.4, color: [255, 170, 90], a: 0.26 };
const greenGlow = { type: 'glow', x: 0.5, y: 0.5, r: 0.4, color: [110, 220, 140], a: 0.14 };
const n = (text) => ({ text });
const q = (who, text) => ({ who, text });

export const SEQUENCES = {
  // ───────────────────────────── 序章 ─────────────────────────────
  prologue: () => ({
    id: 'prologue', music: 'prologue', card: { no: '序章', name: '魔镜的低语', en: 'The Whisper of the Mirror' },
    beats: [
      { img: 'p01-mirror-chamber', cam: 'in', fx: ['fog', 'motes', coldGlow], grade: ['vignette', 'cold'], lines: [
        n('王宫最深处，有一间没有窗的房间。'),
        n('镜子在这里等了三百年，只等一个人来问一句话。'),
      ] },
      { img: 'p02-queen-asks', cam: 'in', fx: ['fog', coldGlow], grade: ['vignette', 'cold'], lines: [
        q('queen', '魔镜啊魔镜——告诉我，谁是这世上最美的女人？'),
      ] },
      { img: 'p03-mirror-face', cam: 'in', fx: ['motes', { ...coldGlow, x: 0.5, a: 0.34 }], grade: ['vignette', 'cold'], lines: [
        q('mirror', '王后陛下，您很美。'),
        q('mirror', '可在森林的另一边，有一位公主——肤如雪，发如乌木，唇如血。'),
        q('mirror', '她比您更美。'),
        n('镜子不会说谎。镜子也从不安慰人。'),
      ] },
      { img: 'p04-rage', cam: 'out', fx: ['smoke'], grade: ['vignette', 'cold'], lines: [
        n('王后没有喊。她只是把王冠摘下来，放在桌上，很轻地说了一句话。'),
        q('queen', '……带她到森林里去。别让我再看见她。'),
      ] },
      { img: 'p05-hunter', cam: 'up', fx: ['motes', 'fog'], grade: ['vignette', 'cold'], lines: [
        q('hunter', '陛下，她只是个孩子。'),
        q('queen', '所以我才叫你去。你最懂怎么让一件事，看起来像一场意外。'),
      ] },
      { img: 'p06-bedroom', cam: 'right', fx: ['motes', { type: 'glow', x: 0.3, y: 0.62, r: 0.2, color: [255, 200, 130], a: 0.2 }], grade: ['vignette', 'cold'], lines: [
        n('那一夜，白雪公主房里的烛火亮到很晚。'),
        n('她不知道，窗外已经有一道影子，看了她很久。'),
      ] },
      { img: 'p07-side-door', cam: 'in', fx: ['motes'], grade: ['vignette', 'cold'], hold: 1.2, lines: [
        n('她只记得，那扇通往后廊的侧门，今夜没有上锁。'),
        n('——她逃了出去。'),
      ] },
    ],
  }),

  // ───────────────────────────── 第一关 ─────────────────────────────
  l1intro: () => ({
    id: 'l1intro', music: 'l1', card: { no: '第一关', name: '城堡回廊迷宫', en: 'The Cloister Maze' },
    beats: [
      { img: 'l1-01-corridor', cam: 'left', fx: ['motes', 'fog'], grade: ['vignette', 'cold'], lines: [
        n('城堡外围的回廊，被王后改成了迷宫。'),
        n('巡逻的守卫举着火把，一队接着一队。'),
        q('snow', '不能被看见。绝对不能。'),
      ] },
    ],
  }),
  l1outro: () => ({
    id: 'l1outro', music: 'l1',
    beats: [
      { img: 'l1-02-hunter-mercy', cam: 'in', fx: ['fog', 'motes'], grade: ['vignette', 'warm'], lines: [
        n('森林边缘，天快亮了。猎人追上了她——却把刀收了起来。'),
        q('hunter', '孩子，往森林深处跑，别回头。'),
        q('snow', '可是王后她——'),
        q('hunter', '我带一颗野兽的心回去交差。她不会知道你还活着。'),
      ] },
      { img: 'l1-03-into-forest', cam: 'out', fx: ['leaves', 'fog'], grade: ['vignette'], hold: 1, lines: [
        n('她跑进了黑森林。'),
        n('身后，猎人独自站了很久，才转身回宫。'),
      ] },
    ],
  }),

  // ───────────────────────────── 第二关 ─────────────────────────────
  l2intro: () => ({
    id: 'l2intro', music: 'prologue', card: { no: '第二关', name: '黑森林奔逃', en: 'The Dark Forest Run' },
    beats: [
      { img: 'l2-01-mirror-again', cam: 'in', fx: ['fog', coldGlow], grade: ['vignette', 'cold'], lines: [
        n('猎人带回了野兽的心。王后把它放在魔镜前。'),
        q('queen', '魔镜啊魔镜——'),
        q('mirror', '她还在。森林里，她还在跑。'),
      ] },
      { img: 'l2-02-assassin', cam: 'right', fx: ['fog', 'smoke'], grade: ['vignette'], lines: [
        n('这一次，王后没有再找心软的人。'),
        q('queen', '去。别让她跑到那群矮人那里。'),
      ] },
    ],
  }),
  l2outro: () => ({
    id: 'l2outro', music: 'finale',
    beats: [
      { img: 'l2-03-cabin', cam: 'in', fx: ['motes', 'fireflies'], grade: ['vignette', 'warm'], lines: [
        n('她不知道跑了多久。杀手不敢踏进矮人的地界——那里有他们自己的规矩。'),
      ] },
      { img: 'l2-04-seven-bowls', cam: 'left', fx: ['motes', warmGlow], grade: ['vignette', 'warm'], lines: [
        n('屋里没有人。桌上摆着七份碗筷，像在等七个人回家。'),
        n('她太饿了。'),
      ] },
      { img: 'l2-05-seven-beds', cam: 'in', fx: ['motes'], grade: ['vignette', 'warm'], lines: [
        n('里屋有七张小床。她在最小的那一张上，睡着了。'),
      ] },
      { img: 'l2-06-dwarfs-return', cam: 'out', fx: ['motes', 'embers'], grade: ['vignette', 'warm'], hold: 1, lines: [
        n('傍晚，门开了。'),
        n('七盏矿灯，七张小脸，一屋子的疲惫和惊讶。'),
        q('doc', '我、我们家里……多了一个人？'),
      ] },
    ],
  }),

  // ───────────────────────────── 第三关 ─────────────────────────────
  l3intro: () => ({
    id: 'l3intro', music: 'l3', card: { no: '第三关', name: '木屋疑踪', en: 'A Stranger at the Table' },
    beats: [
      { img: 'l3-01-breakfast', cam: 'right', fx: ['motes', warmGlow], grade: ['vignette', 'warm'], lines: [
        n('白雪公主讲了自己的遭遇。七个矮人互相看了看，点了头。'),
        q('doc', '你、你-你可以住下。只要你愿意帮我们收拾屋子。'),
        q('happy', '太好啦！今天有热饭吃！'),
        q('grumpy', '……哼。多一张嘴而已。'),
      ] },
      { img: 'l3-02-dwarfs-leave', cam: 'out', fx: ['fog'], grade: ['vignette'], lines: [
        n('第二天天不亮，他们提着矿灯去了矿洞。临走前，说了同一句话——'),
        q('grumpy', '别给陌生人开门！'),
        q('sleepy', '……呼……谁来了都……别开……呼……'),
      ] },
      { img: 'l3-03-queen-intercepts', cam: 'in', fx: ['smoke', 'fog'], grade: ['vignette', 'purple'], hold: 1, lines: [
        n('他们不知道，半路上，有人拦住了他们的脚步。'),
        n('王后不需要杀掉一个矮人。她只需要换一个。'),
      ] },
    ],
  }),
  l3outro: (s) => ({
    id: 'l3outro', music: 'l3b',
    beats: [
      ...(s.flags.l3 === 'wrong' ? [
        { img: 'l3-04b-wrong', cam: 'in', fx: ['fog'], grade: ['vignette', 'purple'], lines: [
          n('被冤枉的那个什么也没说。他只是把帽子拉低了一点。'),
          n('真正的冒名者站在人群里，安静地学着大家的样子。'),
        ] },
      ] : [
        { img: 'l3-04a-exposed', cam: 'in', fx: ['smoke'], grade: ['vignette', 'purple'], lines: [
          n('假的那个笑了。他笑的时候，脸上没有影子。'),
          q('fake', '她早就知道你们在哪儿。'),
          n('黑雾散尽，屋里只剩下六个人，和一地冷汗。'),
        ] },
      ]),
      { img: 'l3-05-fireplace', cam: 'in', fx: ['embers', fireGlow], grade: ['vignette', 'warm'], hold: 1, lines: [
        n('这一夜，矮人们把门闩检查了三遍。'),
        q('doc', '不、不管是谁来，都别开门。'),
        ...(s.flags.l3 === 'wrong' ? [n('他们不知道，那个人还在屋里。')] : []),
      ] },
    ],
  }),

  // ───────────────────────────── 第四关 ─────────────────────────────
  l4intro: () => ({
    id: 'l4intro', music: 'l4', card: { no: '第四关', name: '三访木屋', en: 'Three Visitors' },
    beats: [
      { img: 'l4-01-alone', cam: 'in', fx: ['motes'], grade: ['vignette', 'warm'], lines: [
        n('天亮了，矮人们又去了矿洞。屋里只剩白雪公主，和一整天的安静。'),
        n('从逃命的那一夜到现在，她还没有吃过一口东西。'),
      ] },
    ],
  }),
  l4outro: (s) => ({
    id: 'l4outro', music: 'l4',
    beats: [
      ...(s.flags.l4 === 'poison' ? [
        { img: 'l4-02a-poisoned', cam: 'out', fx: ['smoke', greenGlow], grade: ['green'], lines: [
          n('苹果很甜。甜得像是有人在里面藏了一句话。'),
          n('她倒下去的时候，窗外传来一声很轻的笑。'),
          q('queen', '睡吧，孩子。睡到所有人都忘了你。'),
        ] },
      ] : s.flags.l4 === 'refused' ? [
        { img: 'l4-02b-refused', cam: 'out', fx: ['fog'], grade: ['vignette', 'purple'], lines: [
          n('黄昏，矮人们回来了。门口放着一只篮子，远处有一个背影，慢慢走远。'),
          n('她躲过了所有的恶意，也拒绝了唯一的善意。'),
        ] },
      ] : [
        { img: 'l4-02c-berries', cam: 'in', fx: ['motes', warmGlow], grade: ['vignette', 'warm'], lines: [
          n('浆果是酸的。她忽然想哭。'),
          n('远处树影里，一件黑披风一闪而过。'),
        ] },
      ]),
      ...(s.flags.l4exposed ? [
        { img: 'l4-01-alone', cam: 'in', fx: ['motes', 'smoke'], grade: ['vignette', 'cold'], lines: [
          n('门外落下的黑鳞还在发烫。她把它收进了口袋。'),
          n('鳞片上刻着一行细字：森林深处，光之试炼。'),
        ] },
      ] : []),
      { img: 'l4-03-dragon', cam: 'in', fx: ['lightning', 'smoke', 'feathers'], grade: ['dark'], hold: 1.2, lines: [
        n('天空裂开一道黑色的影子。'),
        n('王后不再假装了。'),
      ] },
    ],
  }),

  // ───────────────────────────── 第五关 ─────────────────────────────
  l5intro: () => ({
    id: 'l5intro', music: 'l4', card: { no: '第五关', name: '森林试炼', en: 'The Trial of Light' },
    beats: [
      { img: 'l5-01-wrecked', cam: 'in', fx: ['feathers', 'smoke'], grade: ['vignette', 'cold'], lines: [
        n('矮人们赶回来的时候，只看见敞开的门，和空气里没有散尽的黑。'),
        q('grumpy', '……是龙。'),
      ] },
      { img: 'l5-02-shrine', cam: 'in', fx: ['fireflies', 'motes', goldGlow], grade: ['vignette', 'gold'], hold: 1, lines: [
        n('森林深处，有一处古老的试炼。传说心怀勇气与善意的人走完它，就能得到蜕变之力。'),
        q('doc', '我、我们去。不是因为我们强——'),
        q('happy', '是因为被带走的是她！'),
        n('七个矮人里，只能有一个走进光里。'),
      ] },
    ],
  }),
  l5outro: (s) => ({
    id: 'l5outro', music: 'l5',
    beats: [
      { img: 'l5-03-shard', cam: 'in', fx: ['sparks', goldGlow], grade: ['vignette', 'gold'], lines: [
        n('每一块碎片，都是一点光。'),
        n('光不会把人变成别人。它只是让一个人，看清自己本来是谁。'),
      ] },
      { img: 'l5-04-transformation', cam: 'up', fx: ['sparks', 'shafts', { ...goldGlow, a: 0.4 }], grade: ['gold'], lines: [
        n('第三块碎片亮起来的时候，那个矮小的矿工不见了。'),
        ...(s.flags.hero === 'dopey' ? [q('prince', '原来……说话，是这种感觉。')] : []),
        n('站在光里的，是一个握着剑的年轻人。'),
      ] },
      { img: 'l5-05-castle', cam: 'out', fx: ['smoke', 'fog'], grade: ['vignette', 'purple'], hold: 1, lines: [
        n('远处的城堡，被黑云压得很低。'),
        q('prince', '等我。'),
        n('他一个人去了。'),
      ] },
    ],
  }),

  // ───────────────────────────── 第六关 ─────────────────────────────
  l6intro: () => ({
    id: 'l6intro', music: 'l6', card: { no: '第六关', name: '城堡决战', en: 'The Dragon Queen' },
    beats: [
      { img: 'l6-01-gate', cam: 'in', fx: ['smoke', 'fog'], grade: ['vignette', 'purple'], lines: [
        n('城堡还是那座城堡。只是火把换了颜色。'),
        n('墙记得每一个从这里逃出去的人。'),
      ] },
    ],
  }),
  l6outro: () => ({
    id: 'l6outro', music: 'prologue',
    beats: [
      { img: 'l6-02-dragon-face', cam: 'in', fx: ['smoke'], grade: ['vignette', 'purple'], lines: [
        n('龙首上，慢慢浮出一张人脸。'),
        q('queen', '我只是想比她美。这有错吗？'),
        q('prince', '……没有了。放手吧。'),
      ] },
      { img: 'l6-03-darkness-breaks', cam: 'out', fx: ['motes', 'shafts', goldGlow], grade: ['vignette', 'gold'], lines: [
        n('黑暗散了。像一场做了太久的梦。'),
      ] },
      { img: 'l6-04-tower', cam: 'in', fx: ['motes', 'shafts'], grade: ['vignette', 'warm'], hold: 1, lines: [
        n('高塔的门开了。光先走了进去。'),
        q('snow', '……是你？'),
      ] },
    ],
  }),

  // ───────────────────────────── 终章 ─────────────────────────────
  finale: () => ({
    id: 'finale', music: 'finale', card: { no: '终章', name: '归途团圆', en: 'The Way Home' },
    beats: [
      { img: 'f01-reunion', cam: 'in', fx: ['motes', warmGlow], grade: ['vignette', 'warm'], lines: [
        n('森林入口，其余六个矮人等在那里。'),
        q('snow', '我就知道，是你们来救我了。'),
      ] },
      { img: 'f02-campfire', cam: 'right', fx: ['embers', 'fireflies', fireGlow], grade: ['vignette', 'warm'], lines: [
        n('那一夜，木屋门前生起了篝火。没有人提王后，也没有人提城堡。'),
        q('happy', '来！为我们的新家人——干杯！'),
        q('grumpy', '……哼。吵死了。'),
        n('他笑得比谁都开心。'),
      ] },
      { img: 'f04-mirror-cracked', cam: 'in', fx: ['motes', 'shafts'], grade: ['vignette', 'cold'], lines: [
        n('王宫深处，那面镜子裂了。'),
        n('镜子里什么都没有——只有一间空了的房间，和一扇开着的门。'),
      ] },
      { img: 'f03-moonlight', cam: 'out', fx: ['fireflies', 'motes'], grade: ['vignette'], hold: 2.4, lines: [
        n('月光落下来，像一层很薄的雪。'),
        n('——完——'),
      ] },
    ],
  }),
};

/** The chapter list of the title screen's chapter select. */
export const CHAPTERS = [
  { id: 'prologue', no: '序章', name: '魔镜的低语', cover: 'p01-mirror-chamber' },
  { id: 'level1', no: '第一关', name: '城堡回廊迷宫', cover: 'l1-01-corridor' },
  { id: 'level2', no: '第二关', name: '黑森林奔逃', cover: 'l2-02-assassin' },
  { id: 'level3', no: '第三关', name: '木屋疑踪', cover: 'l3-01-breakfast' },
  { id: 'level4', no: '第四关', name: '三访木屋', cover: 'l4-01-alone' },
  { id: 'level5', no: '第五关', name: '森林试炼', cover: 'l5-02-shrine' },
  { id: 'level6', no: '第六关', name: '城堡决战', cover: 'l6-01-gate' },
  { id: 'finale', no: '终章', name: '归途团圆', cover: 'f02-campfire' },
];

export const CREDITS = [
  ['h1', '白雪公主与七个小矮人'],
  ['h2', '暗林冒险'],
  ['p', '一个关于光的故事'],
  ['h2', '剧情 · 美术 · 程序'],
  ['p', '设计文档：本项目组'],
  ['p', '像素世界：pixelcore 引擎'],
  ['p', '插画与立绘：AI 图像生成'],
  ['h2', '配音'],
  ['p', '白雪公主　　王后　　猎人'],
  ['p', '万事通　爱生气　开心果　瞌睡虫'],
  ['p', '害羞鬼　喷嚏精　糊涂蛋'],
  ['p', '浆果婆婆　　王子'],
  ['h2', '音乐'],
  ['p', '程序化合成 · 一支光之主题'],
  ['h2', '致谢'],
  ['p', '格林兄弟'],
  ['p', '以及每一个愿意相信陌生人的你'],
  ['fin', '— 完 —'],
];
