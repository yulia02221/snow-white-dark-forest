// src/game/levels/level4-data.js — 第四关「三访木屋」的推理数据：事实、观察、试探、证词与判定。
//
// 规则（玩家只需要理解这一句）：
//   「她的话」和你查到的事实对不上，她就是女巫。
// 每位访客说三句话（①屋里的事 ②门缝里看到的事 ③隔门试探的事）。女巫必有一句是假的，真婆婆三句全真。
// 门缝观察与隔门试探的结果**和身份无关**（真婆婆也可能影子长角）——可疑 ≠ 有罪，只有矛盾才能定罪。
//
// 话题（topic）相同的「事实」与「证词」才能互相印证：值相同 → 'same'（她说得对），值不同 → 'break'（矛盾）。

export const PATIENCE = 6;
export const COST = { same: 2, off: 3, brk: 0 };

/** 每个话题的两个取值：真值由事实决定，谎话取另一个。 */
export const TOPICS = {
  dwarfsNow: ['mine', 'market'], honey: ['half', 'full'], boots: ['rope', 'lace'],
  feet: ['long', 'short'], breath: ['mist', 'none'], shadow: ['same', 'horned'],
  gift: ['leave', 'watch'], hands: ['warm', 'cold'], name: ['all', 'three'],
  hunter: ['gone', 'here'], moon: ['full', 'new'],
};
export const other = (topic, v) => (TOPICS[topic][0] === v ? TOPICS[topic][1] : TOPICS[topic][0]);

/** 屋里的调查点：走到 at 旁边按 E。前三条会被用到，第四条是干扰项（一屏最多 5 个选项，所以只留 4 条）。 */
export const FACTS = [
  { id: 'f-lamps', src: 'room', topic: 'dwarfsNow', value: 'mine', title: '矿灯挂钩', at: [360, 46],
    text: '墙上七个挂钩，六个空着——矮人们天不亮就提着矿灯去了矿洞。' },
  { id: 'f-honey', src: 'room', topic: 'honey', value: 'half', title: '架子上的蜂蜜罐', at: [131, 46],
    text: '架子上的蜂蜜罐只剩半罐，罐口沾着瞌睡虫睡帽上的绒毛。' },
  { id: 'f-boots', src: 'room', topic: 'boots', value: 'rope', title: '长凳上的小靴子', at: [415, 162],
    text: '长凳上七双小靴子，糊涂蛋那双鞋带是断的，用草绳捆着。' },
  { id: 'f-coat', src: 'room', topic: 'hunter', value: 'gone', title: '猎人的旧大衣', at: [313, 46],
    text: '猎人的旧大衣还挂在墙上，袖口有狼血。他昨天把白雪送到林子边就走了。' },
];

/** 门缝里看到的（按住 Q）：每位访客一个观察项，ok / bad 随机，与身份无关。 */
export const LOOKS = {
  apple: { topic: 'feet',
    ok: { value: 'long', short: '脚边的雪踩实了', text: '她的鞋尖朝着门，脚边的雪踩实了一小片——她站了很久。' },
    bad: { value: 'short', short: '脚下干干净净', text: '她的鞋尖朝着林子，脚下干干净净——她刚到。' } },
  silk: { topic: 'breath',
    ok: { value: 'mist', short: '呼出一团白气', text: '夜冷，她呼出一小团白气。' },
    bad: { value: 'none', short: '一口白气也没有', text: '她站了这么久，一口白气也没有。' } },
  granny: { topic: 'shadow',
    ok: { value: 'same', short: '影子和人一样高', text: '月光下，她的影子和她的人一样高、一样驼。' },
    bad: { value: 'horned', short: '影子更高、头上有角', text: '她的影子比人高出一截，头上多出两只角。' } },
};

/** 隔门试探（按 F，每位访客一次）：ok / bad 随机，与身份无关。 */
export const TESTS = {
  apple: { topic: 'gift', ask: '请她把篮子放在门口，退后三步',
    ok: { value: 'leave', short: '她放下篮子退后三步', text: '她爽快地退后三步，把篮子放在门口。' },
    bad: { value: 'watch', short: '她一步不退贴着门缝', text: '她一步不退，眼睛贴着门缝。' } },
  silk: { topic: 'hands', ask: '请她把手伸到灯下',
    ok: { value: 'warm', short: '她的手是热的', text: '她把手伸到灯下：粗糙、皲裂，是热的。' },
    bad: { value: 'cold', short: '她的手冰凉发黑', text: '她把手伸到灯下：冰凉，指尖发黑。' } },
  granny: { topic: 'name', ask: '请她叫出七个矮人的名字',
    ok: { value: 'all', short: '七个名字都叫得出', text: '她一个一个叫得出名字，连糊涂蛋断掉的鞋带都知道。' },
    bad: { value: 'three', short: '只叫得出三个名字', text: '她只叫得出三个名字，其余的都支支吾吾。' } },
};

/**
 * 每位访客的三句证词 + 一句赠礼。says[值] = 她这样说的台词；break = 被驳倒时的台词。
 * room 那一句对应的屋里事实是 `fact`；look / test 那两句的真假取决于玩家观察到的值。
 */
export const STMT = {
  apple: {
    fact: 'f-lamps',
    lines: [
      { topic: 'dwarfsNow', label: '「小矮人去矿洞了」',
        says: { mine: '那几个小矮人？天不亮就提着矿灯去矿洞了，我天天早上从这儿过。', market: '那几个小矮人？一早就去镇上赶集了，我来的路上还碰见他们呢。' },
        brk: '……赶、赶集嘛。我、我也是听人说的。' },
      { topic: 'feet', label: '「我在门口站了很久」',
        says: { long: '我在这门口站了好一会儿，脚都冻僵了。', short: '我刚走到门口，一步也没停。' },
        brk: '……那、那我大概是刚到。' },
      { topic: 'gift', label: '「苹果放门口了」',
        says: { leave: '苹果放门口了，你饿了就吃，不吃也别勉强。', watch: '来，尝一口，就一口——我看着你吃。' },
        brk: '……好、好，我放下就走。' },
    ],
    offer: { text: '孩子，你脸色这样白，是饿了吧？来，尝一口，就一口。', extra: { img: 'food-apple', cap: '对半切开的苹果，红得发亮' } },
  },
  silk: {
    fact: 'f-honey',
    lines: [
      { topic: 'honey', label: '「蜂蜜罐是满的」',
        says: { half: '瞌睡虫那罐蜂蜜，我上回送来的时候只剩半罐了，他总说梦话也惦记着。', full: '瞌睡虫那罐蜂蜜是满的，我今早刚给他送过一罐新的。' },
        brk: '……满、满的嘛。是我记错了。' },
      { topic: 'breath', label: '「夜冷，呼气都是白的」',
        says: { mist: '夜真冷，呼口气都是白的。', none: '我站了这么久，倒是一点也不冷。' },
        brk: '……是、是有点冷。' },
      { topic: 'hands', label: '「我的手是热的」',
        says: { warm: '你看，我的手是热的——刚在火边烤过。', cold: '别碰我，我的手凉得很。' },
        brk: '……我、我这就去烤火。' },
    ],
    offer: { text: '快吃呀，快吃呀，我看着你吃。', extra: { img: 'food-silk', cap: '丝带般的糖霜糕点，干净得没有一点指纹' } },
  },
  granny: {
    fact: 'f-boots',
    lines: [
      { topic: 'boots', label: '「糊涂蛋的鞋带系好了」',
        says: { rope: '糊涂蛋那双鞋带又断了，我给他带了根草绳。', lace: '糊涂蛋的鞋带我昨天才给他系好，今早又松了。' },
        brk: '……草、草绳。是我记岔了。' },
      { topic: 'shadow', label: '「我的影子就这么高」',
        says: { same: '月光底下，我这驼背的影子也就这么高。', horned: '别看我的影子，夜里什么都显得高。' },
        brk: '……是、是显得高。' },
      { topic: 'name', label: '「七个矮人的名字我都叫得出」',
        says: { all: '万事通、爱生气、开心果、瞌睡虫、害羞鬼、喷嚏精、糊涂蛋——我看着他们长大的。', three: '万事通、瞌睡虫、糊涂蛋……其余的，我一时叫不上来。' },
        brk: '……我、我老了，记性不好。' },
    ],
    offer: { text: '篮子放门口了，你饿了就吃，不吃也别勉强。我这就回林子里去。', extra: { img: 'food-berries', cap: '新采的野浆果，篮沿沾着紫色的汁' } },
  },
};

/** 事实与证词是否矛盾：话题不同 → 'off'；值相同 → 'same'；值不同 → 'break'。 */
export function judge(fact, claim) {
  if (fact.topic !== claim.topic) return 'off';
  return fact.value === claim.value ? 'same' : 'break';
}

/** 一局的开局：出场顺序、谁是女巫、每位访客的观察/试探结果、哪一句是谎话。 */
export function rollVisit(rng = Math.random) {
  const kinds = ['apple', 'silk', 'granny'];
  for (let i = kinds.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
  // 浆果婆婆永远是真人；女巫在苹果婆婆 / 丝带婆婆里抽 1 或 2 位
  const two = rng() < 0.5;
  const witches = two ? ['apple', 'silk'] : [rng() < 0.5 ? 'apple' : 'silk'];
  const visit = {};
  for (const k of kinds) {
    const look = rng() < 0.5 ? 'ok' : 'bad', test = rng() < 0.5 ? 'ok' : 'bad';
    const lie = witches.includes(k) ? Math.floor(rng() * 3) : -1;
    visit[k] = { look, test, lie };
  }
  return { order: kinds, witches, visit };
}

/** 这位访客这一局的三句证词（值 + 台词）与可用来对证的事实。 */
export function claimsFor(kind, v) {
  const st = STMT[kind], look = LOOKS[kind][v.look], test = TESTS[kind][v.test];
  const truth = [FACTS.find((f) => f.id === st.fact).value, look.value, test.value];
  return st.lines.map((ln, i) => {
    const value = i === v.lie ? other(ln.topic, truth[i]) : truth[i];
    return { topic: ln.topic, value, text: ln.says[value], label: ln.label, brk: ln.brk, truth: truth[i] };
  });
}
