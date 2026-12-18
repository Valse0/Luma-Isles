import type { Board } from './board';
import type { NightResult } from './sim';

/**
 * Star rating (GDD section 9): 0 on failure, 1 for completing the level,
 * 2 and 3 for using fewer pieces. A level may have several valid solutions.
 */
export function computeStars(board: Board, result: NightResult): 0 | 1 | 2 | 3 {
  if (!result.success) return 0;
  const used = board.playerPieceCount();
  const { three, two } = board.level.stars;
  if (used <= three) return 3;
  if (used <= two) return 2;
  return 1;
}
