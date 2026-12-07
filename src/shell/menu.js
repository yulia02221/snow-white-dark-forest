// src/shell/menu.js — title screen, chapter select, pause menu, settings, credits.
import { el, menuList, onKeys, KEYS } from './ui.js';
import { imageUrl, cachedUrl, preload } from './assets.js';
import { CHAPTERS, CREDITS } from '../story/script.js';

export function createMenus(root, { audio, save, persist, actions }) {
  let node = null, dispose = null;
  function clear() { if (node) { node.remove(); node = null; } if (dispose) { dispose(); dispose = null; } }
  const pick = (it) => { if (audio) audio.ui('ui_select', 0.6); it.action(); };

  function title() {
    clear();
    const has = save.started;
    let armed = false;
    const items = [
      ...(has ? [{ label: '继续', sub: `${CHAPTERS[Math.min(save.chapter, CHAPTERS.length - 1)].no} · ${CHAPTERS[Math.min(save.chapter, CHAPTERS.length - 1)].name}`, action: () => actions.start(save.chapter) }] : []),
      { label: has ? '重新开始' : '开始游戏', action: () => {
        if (has && !armed) { armed = true; list.box.firstChild.lastChild.textContent = '再点一次，确认从头开始'; return; }
        actions.start(0, true);
      } },
      { label: '章节', action: () => chapters(title) },
      { label: '设置', action: () => settings(title) },
    ];
    const list = menuList(items, { onPick: pick, cls: 'tt-menu' });
    const bg = el('div', { class: 'tt-bg' });
    bg.style.backgroundImage = `url("${cachedUrl('title')}")`;
    node = el('div', { class: 'tt' }, bg, el('div', { class: 'tt-shade' }),
      el('div', { class: 'tt-main' },
        el('div', { class: 'tt-kicker', text: 'SNOW WHITE  ·  THE DARK FOREST' }),
        el('h1', { class: 'tt-name' }, '白雪公主与七个小矮人', el('span', { text: '暗 林 冒 险' })),
        el('div', { class: 'tt-rule' }), list.box),
      el('div', { class: 'tt-foot' },
        el('span', { text: '方向键 / WASD 移动　·　E 交互　·　N 笔记　·　Esc 暂停' }),
        el('span', { text: '建议佩戴耳机' })));
    root.append(node);
    dispose = list.dispose;
  }

  async function chapters(back) {
    clear();
    await preload(CHAPTERS.map((c) => c.cover));
    const grid = el('div', { class: 'ch-grid' });
    CHAPTERS.forEach((c, i) => {
      const locked = i > save.unlocked;
      const card = el('button', { class: `ch-card${locked ? ' lock' : ''}${i === save.chapter ? ' cur' : ''}`, style: `background-image:url("${cachedUrl(c.cover)}")` },
        el('div', { class: 'sh' }), el('div', { class: 'no', text: c.no }), el('div', { class: 'tag', text: locked ? '' : (i === save.chapter ? '当前' : '') }), el('div', { class: 'nm', text: c.name }));
      card.addEventListener('click', () => { if (audio) audio.ui('ui_select', 0.6); actions.start(i); });
      grid.append(card);
    });
    const list = menuList([{ label: '返回', action: back }], { onPick: pick, onBack: back });
    node = el('div', { class: 'mn' }, el('div', { class: 'mn-panel' }, el('h2', { class: 'mn-title', text: '章 节' }), grid, list.box));
    root.append(node);
    dispose = list.dispose;
  }

  function pause() {
    clear();
    const list = menuList([
      { label: '继续', action: () => actions.resume() },
      { label: '重新开始本关', action: () => actions.restart() },
      // the first level has no level before it (only the prologue)
      ...(save.chapter >= 2 ? [{ label: '回到上一关', action: () => actions.back() }] : []),
      { label: '跳过这一关', action: () => actions.skip() },
      { label: '线索笔记', action: () => actions.notebook() },
      { label: '设置', action: () => settings(pause) },
      { label: '返回标题', action: () => actions.quit() },
    ], { onPick: pick, onBack: () => actions.resume() });
    node = el('div', { class: 'mn' }, el('div', { class: 'mn-panel' }, el('h2', { class: 'mn-title', text: '暂 停' }), list.box));
    root.append(node);
    dispose = list.dispose;
  }

  function settings(back) {
    clear();
    const s = save.settings;
    const row = (label, ctl) => el('div', { class: 'st-row' }, el('span', { text: label }), ctl);
    const slider = (key, onChange) => {
      const i = el('input', { type: 'range', min: '0', max: '100', value: String(Math.round(s[key] * 100)) });
      i.addEventListener('input', () => { s[key] = +i.value / 100; onChange(); persist(); });
      return i;
    };
    const choice = (key, opts, onChange) => {
      const box = el('div', { class: 'opt' });
      const bs = opts.map(([v, label]) => {
        const b = el('button', { class: s[key] === v ? 'on' : '', text: label });
        b.addEventListener('click', () => { s[key] = v; bs.forEach((x, k) => x.classList.toggle('on', opts[k][0] === v)); onChange(); persist(); if (audio) audio.ui('ui_move', 0.5); });
        box.append(b);
        return b;
      });
      return box;
    };
    const body = el('div', {},
      row('音乐', slider('music', actions.applySettings)),
      row('音效', slider('sfx', actions.applySettings)),
      row('剧情自动播放', choice('auto', [[true, '开'], [false, '关']])),
      row('画质', choice('quality', [['auto', '自动'], ['high', '高'], ['med', '中'], ['low', '低']], actions.applySettings)),
      el('div', { class: 'st-keys', html: [
        ['方向键 / WASD', '移动'], ['E / 回车', '交互'], ['Q', '窥视（按住）'], ['空格', '跳跃'], ['↓ / Shift', '滑铲'],
        ['J / Z', '攻击（第五关：连按三下 / 长按蓄力 · 第六关：光刃）'], ['K / X', '本事（第六关：圣光冲击）'], ['L / C', '旋风斩（第五关）'],
        ['N / Tab', '线索笔记'], ['Esc / P', '暂停（可跳过本关 / 回到上一关）'],
      ].map(([k, v]) => `<div><b>${k}</b>${v}</div>`).join('') }));
    const list = menuList([{ label: '返回', action: back }], { onPick: pick, onBack: back });
    node = el('div', { class: 'mn' }, el('div', { class: 'mn-panel' }, el('h2', { class: 'mn-title', text: '设 置' }), body, list.box));
    root.append(node);
    dispose = list.dispose;
  }

  function credits() {
    clear();
    const roll = el('div', { class: 'cr-roll' });
    for (const [kind, text] of CREDITS) roll.append(el(kind === 'p' ? 'p' : kind === 'fin' ? 'div' : kind, { class: kind === 'fin' ? 'fin' : '', text }));
    const end = el('div', { class: 'cr-end' }, el('div', { class: 'fin', text: '谢 谢' }), el('p', { text: '愿你也被光照到过' }), el('button', { text: '返回标题', onclick: (e) => { e.stopPropagation(); actions.quit(); } }));
    node = el('div', { class: 'cr' }, roll, end);
    const skip = () => { roll.style.animationPlayState = 'paused'; roll.style.opacity = '0'; end.classList.add('on'); off(); };
    const off = onKeys(new Set(['Escape', 'Enter', 'Space']), skip);
    node.addEventListener('click', skip);
    root.append(node);
    dispose = off;
    setTimeout(() => { if (node) end.classList.add('on'); }, 48000);
  }

  return { title, chapters, pause, settings, credits, clear, get open() { return !!node; } };
}
