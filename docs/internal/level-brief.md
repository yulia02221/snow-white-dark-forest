# 关卡制作说明（所有关卡共用）

> 内部文档。每一个关卡由一位制作者负责一个文件：`src/game/levels/levelN.js`，导出 `createLevelN(app, ctx)`。
> 目标：把《白雪公主与七个小矮人：暗林冒险》做成浏览器里能直接玩的、美术与手感都达到商业独立游戏水准的像素游戏。
> 画面内部分辨率 **480 × 270**（像素整数倍放大到窗口）。

## 0. 硬性规则

1. **只有"关卡内人物会动"的部分用像素画。** 剧情过场与人物对话由外壳（shell）用插画 + 字幕完成，你不需要做；你只负责关卡内的可玩部分。
2. **审美标准极高**：每一关都要像一张可以截图当壁纸的画。参考 `docs/internal/guide-art.md`（世界、材质、8 套情绪光、活物、验收清单）与 `docs/internal/guide-characters.md`（角色）。这两份是本项目专用的实现指南，**动手前先通读相关章节**。
3. **不要重画角色**：角色库在 `src/game/chars/`（见 §3）。需要新角色时，在自己的关卡文件里用 `createBiped` / `createQuadruped` / `createPlan` 新建，并把自己的色阶加进本关调色板。
4. **只改自己的关卡文件**（以及你自己新建的、以关卡名开头的辅助文件，例如 `src/game/levels/level3-data.js`）。**不要**改 `src/game/chars/*`、`src/game/kit/*`、`src/shell/*`、`src/story/*`、`index.html`、`main.js`、`src/game/levels/index.js`、`src/game/levels/stub.js`、其他关卡文件。发现共用代码有问题就在报告里写出来，不要自行修改。
5. 代码注释用中文或英文均可，风格与现有文件一致。不要写 README / 文档文件。

## 1. 环境与命令（这台机器的坑）

- 项目根：`c:\Users\Lenovo\Desktop\游戏\snow-white-dark-forest`（路径含中文，**在脚本文件里不要写这个路径**，用相对路径或把 cwd 设好）。
- Node 不在 PATH 上：`& "C:\Program Files\Lenovo\AIAgent\mcp\node-v24.18.0-win-x64\node.exe" <script> ...`
- **PowerShell 5 会吃掉原生参数里的双引号**：任何带 JSON 的参数都写成文件再传路径（见下）。
- 没有 ffmpeg / Python / sharp。图片处理用 `$S/scripts/refkit.mjs`（`crop <in> <out> <x> <y> <w> <h> [--scale N]`、`sheet` 等）。
- `$S = "C:\Users\Lenovo\.trae-cn\skills\pixelcore"`（引擎与参考文档的源头；项目里的 `engine/` 是它的副本）。
- 开发服务器端口 8692（`scripts/shot-shell.mjs` 会在没启动时自动起一个）。

### 截图 / 试玩（唯一验证手段，必须做）

```powershell
# 1) 写步骤文件（临时目录，不要放进项目）
#    C:\Users\Lenovo\AppData\Local\Temp\snowwhite\levelN.json
#    步骤：{"wait":毫秒} {"key":"KeyD","hold":毫秒} {"shot":"名字.png"} {"eval":"JS 表达式"}
#    {"waitFor":"!!(window.__dev && window.__dev.ctx)"} 等待进入关卡
# 2) 跑
& "C:\Program Files\Lenovo\AIAgent\mcp\node-v24.18.0-win-x64\node.exe" scripts/shot-shell.mjs `
    --query "level=levelN&mute=1" --size 1920x1080 --out shots/levelN --steps "C:\Users\Lenovo\AppData\Local\Temp\snowwhite\levelN.json"
# 3) 看图（Read 工具读 PNG；大图会被缩到长边 1024，所以要裁剪局部再放大看细节）
& "C:\Program Files\Lenovo\AIAgent\mcp\node-v24.18.0-win-x64\node.exe" "$S\scripts\refkit.mjs" crop shots/levelN/a.png shots/levelN/a-zoom.png 0 0 960 540 --scale 1
```

- `--size 1920x1080` 时画面是 4 倍整数放大（1 像素 = 4×4），裁剪时用这个倍数换算。
- 首次加载要编译着色器，约 10–15 秒；`waitFor` 之后再多等 1500–2500 ms 再截图。
- 键盘：`a.input.axisX()/axisY()`（方向键 / WASD / 手柄 / 触屏摇杆），动作名：`interact`（E / 空格 / 回车）、`peek`（Q / Shift，可自行决定）、`jump`、`slide`、`run`。触屏按钮通过 `ctx.hud.begin({ touch: { buttons: [{ label, action, hold? }] } })` 声明。
- 开发入口：`index.html?level=levelN&mute=1` 直接进关卡；`&hero=doc|grumpy|happy|sleepy|bashful|sneezy|dopey` 设定第五、六关选中的小矮人；`&flags=k:v,k2:v2` 写存档标记。关卡里的存档标记用 `ctx.app` 之外的 `ctx.save`（`ctx.flag(k, v)` 写、`ctx.save.flags[k]` 读）。
- 页面状态：`window.__px.state()` 返回 `{ scene, hero, cam, box, fps, ... }`（`hero` 来自你的 `scene.inspect()`）。**把它写进 `inspect()`**，这样截图脚本能确认角色位置、相机和帧率。

## 2. 关卡骨架：`src/game/kit/topdown.js` + 参考关卡 `src/game/levels/level1.js`

**先读 `src/game/levels/level1.js`（参考实现，已验证可运行）**，它演示了：ASCII 地图 → `parseGrid`（8 px 瓦片）→ `bakeScene`（地板 / 3/4 墙体 / 火把 / 烘焙光）→ 角色 → `createStage` → 守卫视野 → `ctx.complete`。

- `createGrid(rows, 8, { solidChars })`：碰撞网格。`grid.move(x, y, dx, dy, r)` 沿墙滑动；`grid.los(x0,y0,x1,y1)` 视线；`grid.sees(x, y, ang, half, range, tx, ty)` 视锥 + 视线；`grid.solidAt(x, y)`；`grid.set(cx, cy, v)` 开关格子（例如拉杆开门）。
- `createStage(app, ctx, o)`：场景骨架。
  - `o.grid` `o.hero` `o.palette`（调色板名）`o.env`（环境光对象，见 guide-art §3）`o.bake(a, stage)`（返回 `bakeScene` 的结果）`o.hud`（`ctx.hud.begin` 的参数）`o.start` `{x, y}` `o.speed` `o.heroRadius` `o.focusY`。
  - 回调：`onEnter(a, stage)`、`onUpdate(dt, a, stage)`、`onRender(r, stage)`。**烘焙里 `ctx.addLight` 的静态光由骨架每帧自动加回**；`onRender` 里再加动态光（`r.addLight({ x, y, color: hexToLinear(0x..), intensity, radius, kind: 'point' })`）。
  - `stage.add(actor)` 把角色加入按脚底 y 排序的绘制列表；`stage.addDrawable({ y, draw(r) })` 加任意有深度的物件；`stage.heroX/heroY/heroVx/heroVy`、`stage.speed`、`stage.canMove`、`stage.place(x, y)`、`stage.nearest(items, reach)`、`stage.cam.shake(v)`。
  - `stage.scene` 就是要返回的场景对象（`{ camera, enter, update, render, inspect }`）。外壳在对话 / 菜单打开时会暂停 `update`，但 `render` 仍在跑。
  - 相机：`stage.cam`（float 左上角，已夹在世界范围内），`a.renderer.setScreenShake` 由骨架处理。
- **横向卷轴关卡（第二关）不用这个骨架**：自己用引擎的 `createPlatformer` / `createHero` / `createCamera`（读 `$S/references/*.md` 与 guide-art §2），场景对象形状相同（`{ camera, enter, update, render, inspect }`）。

## 3. 角色库 `src/game/chars/`

```js
import { createSnow, createDwarf, DWARF_IDS, createGuard, createHunter, createQueen, createPrince,
         createGranny, createAssassin, createWolf, createBoar, createDeer, createCrow,
         charRamps, DIRS, hands } from '../chars/index.js';
```

- 每个角色是 `createActor(rig, opts)` 包出来的 **actor**：`actor.step(dt, x, y, vx, vy)`（脚底世界坐标 + 速度，8 方向自动选视角、步幅按距离推进不滑步）、`actor.draw(r, z?)`、`actor.face('up'|'down'|'left'|'right'|...8 个方向)`、`actor.faceToward(tx, ty)`、`actor.s.fixed`（每帧写进姿势的固定字段：`legs: 'sit'`、`seat`、`hands: hands(u0, v0, u1, v1)`、`bow`、`nod`、`swing`…）、`actor.s.aim = { x, y }`（让形体明暗朝向最近的光源）、`actor.R.bounds(x, y, out)`（世界包围盒）、`actor.at(u, v)`（关节 → 世界坐标）。
- 尺寸：白雪 H=26，小矮人 19–23，守卫 28，猎人 29，王后 34，王子 30，三个老妇 20–24，刺客 27，狼 L=26，野猪 28，鹿 30。
- `charRamps('snow', 'dwarfs', 'guard', ...)` 返回这些角色用到的**全部色阶**，必须加进本关调色板（`buildPalette({ ramps: [环境色阶..., ...charRamps(...), ...mixRamps(...)] })`），否则角色的颜色会被吸附到环境色上。**每关只放本关真正出场的角色**（调色板上限 256 色；`buildPalette` 超限会抛错并告诉你是哪一关）。
- 七个小矮人：`doc` 万事通（青绿帽、长白胡）、`grumpy` 爱生气（红帽、黑胡）、`happy` 开心果（橙帽、圆胖）、`sleepy` 瞌睡虫（淡紫睡帽带绒球）、`bashful` 害羞鬼（绿宽檐帽）、`sneezy` 喷嚏精（芥末黄帽、红鼻子、蓝手帕）、`dopey` 糊涂蛋（紫软帽、无胡、大耳朵、最矮）。`createDwarf(id, { carry: 'lantern' | 'pick' | null })`。
- 乌鸦：`const drawCrow = createCrow(); drawCrow(r, x, y, flap0to1, facing±1, perched)`。

## 4. 外壳给关卡的 `ctx`

| 字段 | 用途 |
|---|---|
| `ctx.hud.begin({ hearts, breath, hunger, shards, chase, boss, pips, touch, objective })` / `ctx.hud.set({ hearts, breath 0..1, hunger, shards, chase 0..1, boss 0..1 })` | 关卡内界面（DOM，中文清晰）。骨架的 `o.hud` 会替你调 `begin` |
| `ctx.objective(text)` `ctx.hint(html, 秒)` `ctx.prompt(text, key)` `ctx.toast(text)` `ctx.big(text, bad)` `ctx.hud.vignette(0..1)` `ctx.hud.tint(color, alpha)` `ctx.hud.flash()` `ctx.hud.black(on)` | 提示、交互提示、屏幕效果 |
| `ctx.say(lines, { choices })` → Promise | 人物对话（**插画立绘 + 字幕**，不是像素）。`lines: [{ who, text, portrait?, side?, extra?: { img, cap } }]`（没有 `who` 就是旁白），`who` 是 `src/story/cast.js` 里的角色 id（`snow` `doc` `grumpy` `happy` `sleepy` `bashful` `sneezy` `dopey` `queen` `hunter` `prince` `granny` `silk` `apple` `mirror` `narr`…）；`choices: [{ label, value }]`（**字段是 `label`**）放在最后一句之后，返回所选 `value`（取消返回 null）。`sides: { snow: 'l', doc: 'r' }` 可固定左右。对话期间外壳会暂停你的 `update` |
| `ctx.clue({ id, who, text, source })` | 记进笔记本（会提示"笔记已更新"，返回是否是新线索）。`who` 是这条线索**关于谁**的角色 id（笔记本按人分页，用该角色的立绘与名字），`text` 是线索正文，`source` 是出处（如 `'第三关 · 卧室'`）。**字段是 `who`，不是 `title`** |
| `ctx.sfx(id)` `ctx.ui(id)` `ctx.tone(voice, n)` `ctx.music(id)` `ctx.layer(k, on)` `ctx.ambience(id, gain)` | 声音（全部程序合成）。**曲目**：`title` `prologue` `l1` `l1chase` `l2` `l3` `l3b` `l4` `l5`（`ctx.layer(2..7, true)` 每拿到一块碎片开一层）`l6` `boss` `finale`。**环境声**：`wind` `rain` `fire` `water` `hum`。**心跳**：`ctx.audio.beat(rate 1..1.6, gain)`；**提示音**：`ctx.audio.chime('clue' \| 'shard' \| 'good' \| 'bad' \| 'shard5')`。`ctx.sfx(id)` 的 id 是引擎自带音效名（见 `$S/references/audio.md`），常用：`step` `door` `hit` `pickup` `jump` `land` `alarm` `death` `ui_back` |
| `ctx.complete(result)` | 过关：淡出，把 `result` 交给剧情（例如 `{ hero: 'doc' }`、`{ escaped: true }`） |
| `ctx.fail(text)` / `ctx.restart()` | 失败：显示原因、淡出、重开本关 |
| `ctx.blocked` | 对话 / 菜单打开时为 true（骨架已用它冻结主角移动） |
| `ctx.setHero(id)` `ctx.flag(k, v)` `ctx.save.flags` | 存档标记 |

**关卡必须以 `ctx.complete(result)` 结束**（或 `ctx.fail` 重来）。剧情脚本（`src/story/script.js`）已经写好每关前后的过场与对白，`result` 会被存进 `save.flags[levelN]`；请按 §6 各自的约定返回。

## 5. 美术与验收（每一关都要过）

1. **先读 guide-art 的 §1（顶视角世界）、§3（光：模型 + 8 套情绪光配方）、§4（材质）、§5（活物）、§7（验收清单）、§8（调色板）**。横版关卡读 §2。
2. **绝不在固有色里画光影**：固有色是未受光的中间调（亮度 ≈ .22–.30），明暗交给引擎。地板 `occ 0` + 法线朝上（`ny ≈ -0.72`）；墙顶 `occ 255`、墙面 `occ 0`；道具 / 细杆 / 火把 `occ 0`；发光像素 `occ: emisGIOcc(160), emis: 220`。
3. **烘焙 z 测试会悄悄丢像素**：道具要比它脚下的地面更近（`z: Z.PROP - 0.004` 或更近）；凹陷 / 缝隙用 `ztest: false`。检查 `baked.stats.hidden`，丢得多说明有东西被吃掉了。
4. **光**：每关一种主导情绪（见 guide-art §3.9 的八种配方），冷暖对比、一处主光、其余压暗；`toe` / `litClamp` / `emissiveGain` / `bloom` 按配方给。角色要能被主光照到（`actor.s.aim` 指向最近的光源）。
5. **活物**：火把用 `createLamp` + `life.add`（`model: 'flame'`、`fixture: 'bracket' | 'post' | 'lantern'`，见 guide-art §5），或每帧 `r.addLight` + `r.fx` 火花；再加飞蛾 / 尘埃 / 萤火 / 落叶等小生命（`r.fx`、`createParticles` 等，见 §5）。
6. **可读性**：主角、敌人、可交互物在任何光照下都要一眼看清；危险用暖红 / 毒绿，安全用冷蓝 / 暖黄。
7. **性能**：`baked.stats.msPerScreen` < 250；`window.__px.state().fps` 稳定。
8. **截图自查**：整体构图一张 + 关键局部放大（角色、道具、光斑、UI）。逐条对照 guide-art §7 的验收清单，发现问题就改，改完再截图。

## 6. 交付

在报告里写：做了什么、验证了什么（截图路径）、已知问题、需要共用代码改动的建议（不要自己改）。不要写文档文件。
