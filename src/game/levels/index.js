// src/game/levels/index.js — the level registry. Each level is a factory `(app, ctx) => scene` in its own file.
import { createLevel1 } from './level1.js';
import { createLevel2 } from './level2.js';
import { createLevel3 } from './level3.js';
import { createLevel4 } from './level4.js';
import { createLevel5 } from './level5.js';
import { createLevel6 } from './level6.js';

export const LEVELS = {
  level1: createLevel1, level2: createLevel2, level3: createLevel3,
  level4: createLevel4, level5: createLevel5, level6: createLevel6,
};
