// src/story/cast.js — who speaks, how they are named and which portrait belongs to them.

export const CAST = {
  narrator: { name: '', portrait: null, color: '#e6c88f' },
  snow: { name: '白雪公主', portrait: 'pt-snow', color: '#d8485c' },
  queen: { name: '王后', portrait: 'pt-queen', color: '#8f74d6' },
  mirror: { name: '魔镜', portrait: null, color: '#9cc3ea' },
  hunter: { name: '猎人', portrait: 'pt-hunter', color: '#7aa874' },
  doc: { name: '万事通', portrait: 'pt-doc', color: '#45b0a6' },
  grumpy: { name: '爱生气', portrait: 'pt-grumpy', color: '#d04a40' },
  happy: { name: '开心果', portrait: 'pt-happy', color: '#ee9a3e' },
  sleepy: { name: '瞌睡虫', portrait: 'pt-sleepy', color: '#9696e0' },
  bashful: { name: '害羞鬼', portrait: 'pt-bashful', color: '#74c27e' },
  sneezy: { name: '喷嚏精', portrait: 'pt-sneezy', color: '#e0bc40' },
  dopey: { name: '糊涂蛋', portrait: 'pt-dopey', color: '#a476dc' },
  granny: { name: '浆果婆婆', portrait: 'pt-granny', color: '#b878d0' },
  silk: { name: '丝带婆婆', portrait: 'pt-silk', color: '#e88cb8' },
  apple: { name: '苹果婆婆', portrait: 'pt-apple', color: '#88ba5e' },
  fake: { name: '？？？', portrait: null, color: '#6a6a7a' },
  prince: { name: '王子', portrait: 'pt-prince-doc', color: '#e6c88f' },
  dragon: { name: '恶龙王后', portrait: 'pt-dragonqueen', color: '#c5384a' },
  guard: { name: '守卫', portrait: null, color: '#8a94a8' },
  assassin: { name: '杀手', portrait: null, color: '#5a5a6a' },
};

export const DWARFS = ['doc', 'grumpy', 'happy', 'sleepy', 'bashful', 'sneezy', 'dopey'];

/** Each dwarf's signature colour (hat / sash), shared by the pixel sprites, the HUD and the notebook. */
export const DWARF_COLORS = {
  doc: 0x3fa39a, grumpy: 0xc8443c, happy: 0xe8903a, sleepy: 0x8f8fd8, bashful: 0x6fb878, sneezy: 0xd8b23a, dopey: 0x9a6fd0,
};

/** The same colours as CSS strings. */
export const cssColor = (hex) => `#${hex.toString(16).padStart(6, '0')}`;

/** What the seven dwarfs are called in the pixel levels (role, trait) — used by Level 5's character select. */
export const DWARF_INFO = {
  doc: { role: '解谜', trait: '严谨博学，说话偶尔结巴', power: '看破隐藏机关与陷阱', hair: 'silver-blond' },
  grumpy: { role: '坦克', trait: '脾气暴躁，嘴硬心软', power: '近战伤害高，生命厚', hair: 'black' },
  happy: { role: '辅助', trait: '乐观开朗，爱笑', power: '自带回血技能', hair: 'auburn' },
  sleepy: { role: '侦察', trait: '常年犯困，心思细腻', power: '短暂隐身，发现隐藏道路', hair: 'grey' },
  bashful: { role: '刺客', trait: '腼腆易脸红，做事细心', power: '潜行时伤害提升', hair: 'light brown' },
  sneezy: { role: '远程', trait: '花粉过敏，直率热心', power: '风系远程攻击', hair: 'white-blond' },
  dopey: { role: '运气', trait: '不会说话，天真可爱', power: '稀有掉落，随机事件更有利', hair: 'dark-brown' },
};
