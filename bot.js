// Smart AI Bot for 2-Dice Custom Ludo (solo practice / testing)

(function (root) {
  'use strict';

  const Board = typeof module !== 'undefined' && module.exports
    ? require('./board.js')
    : root.LudoBoard;
  const Engine = typeof module !== 'undefined' && module.exports
    ? require('./engine.js')
    : root.LudoEngine;

  function chooseBestAction(state) {
    const actions = Engine.getLegalActions(state);
    if (!actions.hasAnyAction) return null;

    const player = state.players[state.currentPlayerIndex];
    const opponent = state.players[1 - state.currentPlayerIndex];
    const activeCount = player.pieces.filter((p) => p.progress >= 0 && p.progress < 56).length;

    const candidates = [];

    if (actions.canUnlock) {
      const pieceId = actions.unlockPieceIds[0];
      let score = activeCount === 0 ? 600 : activeCount === 1 ? 300 : 140;
      candidates.push({ type: 'UNLOCK', pieceId, score });
    }

    for (const [pieceIdStr, opts] of Object.entries(actions.movesByPiece)) {
      const pieceId = Number(pieceIdStr);
      const piece = player.pieces.find((p) => p.id === pieceId);

      for (const [dieKey, dieIndex] of [['die0', 0], ['die1', 1]]) {
        const target = opts[dieKey];
        if (target === null) continue;

        let score = target * 2; // Prefer advancing further

        // 1. Reaching Home
        if (target === 56) {
          score += 1000;
        } else if (target >= 51 && piece.progress <= 50) {
          // Entering protected home column
          score += 240;
        }

        // 2. Capture opponent on non-safe track square
        if (target >= 0 && target <= 50) {
          const trackIdx = Board.getTrackIndex(player.color, target);
          if (Board.isSafeTrackIndex(trackIdx)) {
            score += 160;
          } else {
            const captures = opponent.pieces.filter(
              (op) =>
                op.progress >= 0 &&
                op.progress <= 50 &&
                Board.getTrackIndex(opponent.color, op.progress) === trackIdx
            ).length;
            if (captures > 0) {
              score += 550 * captures;
            }
          }
        }

        // 3. Leaving a safe house carries slight risk if unsafe target
        if (piece.progress >= 0 && piece.progress <= 50) {
          const curIdx = Board.getTrackIndex(player.color, piece.progress);
          if (Board.isSafeTrackIndex(curIdx) && target <= 50) {
            const targetIdx = Board.getTrackIndex(player.color, target);
            if (!Board.isSafeTrackIndex(targetIdx)) {
              score -= 35;
            }
          }
        }

        candidates.push({ type: 'MOVE', pieceId, dieIndex, score });
      }
    }

    candidates.sort((a, b) => b.score - a.score);
    return candidates[0] || null;
  }

  const LudoBot = {
    chooseBestAction,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = LudoBot;
  } else {
    root.LudoBot = LudoBot;
  }
})(typeof window !== 'undefined' ? window : globalThis);
