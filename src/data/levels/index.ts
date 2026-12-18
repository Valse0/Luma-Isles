import { parseLevel, type LevelData } from '../../core/level';
import l01 from './level-01.json';
import l02 from './level-02.json';
import l03 from './level-03.json';
import l04 from './level-04.json';
import l05 from './level-05.json';
import l06 from './level-06.json';
import l07 from './level-07.json';
import l08 from './level-08.json';
import l09 from './level-09.json';
import l10 from './level-10.json';

/** The first 10 test levels (GDD section 11). Validated at load time. */
export const LEVELS: readonly LevelData[] = [l01, l02, l03, l04, l05, l06, l07, l08, l09, l10].map(parseLevel);
