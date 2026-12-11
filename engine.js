// Pure game rules engine for 2-Dice Custom Ludo.
// Rules:
// - 2 players on opposite corners (1v1), 4 pieces each.
// - Played with 2 dice every turn.
// - Total sum === 7 unlocks a new piece from base (consumes both dice).
// - Total sum === 10 grants another roll (bonus turn) after current moves finish.
// - Player can move any valid die (dice1 or dice2) in any order on any unlocked piece.
// - No safe houses on the track EXCEPT the start square near each color's home (indices 0, 13, 26, 39).

(function (root) {
  'use strict';

  const Board = typeof module !== 'undefined' && module.exports
    ? require('./board.js')
    : root.LudoBoard;

  function cloneState(state) {
    return JSON.parse(JSON.stringify(state));
  }

  function rollFairDie() {
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      const buf = new Uint32Array(1);
      // Rejection sampling to avoid modulo bias
      const limit = Math.floor(0xffffffff / 6) * 6;
      let val;
      do {
        crypto.getRandomValues(buf);
        val = buf[0];
      } while (val >= limit);
      return (val % 6) + 1;
    }
    return Math.floor(Math.random() * 6) + 1;
  }

  function createInitialState(options = {}) {
    const p1Color = options.p1Color || 'red';
    const oppositeMap = {
      red: 'yellow',
      yellow: 'red',
      green: 'blue',
      blue: 'green',
    };
    const p2Color = options.p2Color || oppositeMap[p1Color];

    const makePieces = () => [
      { id: 0, progress: -1 },
      { id: 1, progress: -1 },
      { id: 2, progress: -1 },
      { id: 3, progress: -1 },
    ];

    return {
      mode: options.mode || 'online', // 'online' | 'local' | 'bot'
      turnNumber: 1,
      currentPlayerIndex: 0,
      phase: 'ROLL', // 'ROLL' | 'MOVE' | 'GAME_OVER'
      dice: [0, 0],
      diceUsed: [false, false],
      bonusRoll: false,
      winner: null,
      players: [
        {
          id: 0,
          color: p1Color,
          name: options.p1Name || 'Player 1',
          isBot: false,
          pieces: makePieces(),
        },
        {
          id: 1,
          color: p2Color,
          name: options.p2Name || (options.mode === 'bot' ? 'Ludo Bot' : 'Player 2'),
          isBot: options.mode === 'bot',
          pieces: makePieces(),
        },
      ],
      lastEvent: null,
    };
  }

  function getLegalActions(state) {
    if (state.phase !== 'MOVE') {
      return {
        canUnlock: false,
        unlockPieceIds: [],
        movesByPiece: {},
        hasAnyAction: false,
      };
    }

    const player = state.players[state.currentPlayerIndex];
    const [d0, d1] = state.dice;
    const [u0, u1] = state.diceUsed;
    const neitherUsed = !u0 && !u1;
    const sumIsSeven = d0 + d1 === 7;

    const unlockPieceIds = [];
    const movesByPiece = {};
    let hasMove = false;

    for (const piece of player.pieces) {
      if (piece.progress === -1) {
        if (neitherUsed && sumIsSeven) {
          unlockPieceIds.push(piece.id);
        }
      } else if (piece.progress >= 0 && piece.progress < 56) {
        const die0Target = !u0 && piece.progress + d0 <= 56 ? piece.progress + d0 : null;
        const die1Target = !u1 && piece.progress + d1 <= 56 ? piece.progress + d1 : null;
        if (die0Target !== null || die1Target !== null) {
          movesByPiece[piece.id] = {
            die0: die0Target,
            die1: die1Target,
          };
          hasMove = true;
        }
      }
    }

    const canUnlock = unlockPieceIds.length > 0;
    return {
      canUnlock,
      unlockPieceIds,
      movesByPiece,
      hasAnyAction: canUnlock || hasMove,
    };
  }

  function applyRoll(state, d0, d1) {
    if (state.phase !== 'ROLL') {
      return { ok: false, error: 'Not in ROLL phase', state };
    }
    if (!Number.isInteger(d0) || !Number.isInteger(d1) || d0 < 1 || d0 > 6 || d1 < 1 || d1 > 6) {
      return { ok: false, error: 'Invalid dice values', state };
    }

    const next = cloneState(state);
    const sum = d0 + d1;
    const isTen = sum === 10;

    next.dice = [d0, d1];
    next.diceUsed = [false, false];
    next.bonusRoll = isTen;
    next.phase = 'MOVE';

    const actions = getLegalActions(next);
    if (!actions.hasAnyAction) {
      // No moves possible with this roll
      next.diceUsed = [true, true];
      next.phase = 'ROLL';
      if (isTen) {
        // Sum is 10: still gets another chance!
        next.bonusRoll = false;
        next.lastEvent = {
          type: 'ROLL',
          playerIndex: next.currentPlayerIndex,
          dice: [d0, d1],
          sum,
          bonusRoll: true,
          autoSkipped: true,
          turnChanged: false,
        };
      } else {
        const prevPlayer = next.currentPlayerIndex;
        next.currentPlayerIndex = 1 - next.currentPlayerIndex;
        next.turnNumber += 1;
        next.lastEvent = {
          type: 'ROLL',
          playerIndex: prevPlayer,
          dice: [d0, d1],
          sum,
          bonusRoll: false,
          autoSkipped: true,
          turnChanged: true,
        };
      }
    } else {
      next.lastEvent = {
        type: 'ROLL',
        playerIndex: next.currentPlayerIndex,
        dice: [d0, d1],
        sum,
        bonusRoll: isTen,
        autoSkipped: false,
        turnChanged: false,
      };
    }

    return { ok: true, state: next };
  }

  function applyUnlock(state, pieceId) {
    if (state.phase !== 'MOVE') {
      return { ok: false, error: 'Not in MOVE phase', state };
    }
    if (state.diceUsed[0] || state.diceUsed[1]) {
      return { ok: false, error: 'Both dice must be unused to unlock with sum 7', state };
    }
    if (state.dice[0] + state.dice[1] !== 7) {
      return { ok: false, error: 'Total sum must be 7 to unlock a piece', state };
    }

    const next = cloneState(state);
    const playerIdx = next.currentPlayerIndex;
    const player = next.players[playerIdx];
    const piece = player.pieces.find((p) => p.id === pieceId);
    if (!piece || piece.progress !== -1) {
      return { ok: false, error: 'Invalid piece to unlock', state };
    }

    piece.progress = 0; // Lands on player's start square (safe house)
    next.diceUsed = [true, true];
    next.bonusRoll = false;
    next.phase = 'ROLL';
    next.currentPlayerIndex = 1 - playerIdx;
    next.turnNumber += 1;
    next.lastEvent = {
      type: 'UNLOCK',
      playerIndex: playerIdx,
      color: player.color,
      pieceId,
      dice: [...next.dice],
      turnChanged: true,
    };

    return { ok: true, state: next };
  }

  function applyMove(state, pieceId, dieIndex) {
    if (state.phase !== 'MOVE') {
      return { ok: false, error: 'Not in MOVE phase', state };
    }
    if (dieIndex !== 0 && dieIndex !== 1) {
      return { ok: false, error: 'Invalid dieIndex', state };
    }
    if (state.diceUsed[dieIndex]) {
      return { ok: false, error: 'That die has already been used', state };
    }

    const next = cloneState(state);
    const playerIdx = next.currentPlayerIndex;
    const otherIdx = 1 - playerIdx;
    const player = next.players[playerIdx];
    const other = next.players[otherIdx];
    const piece = player.pieces.find((p) => p.id === pieceId);
    const dieValue = next.dice[dieIndex];

    if (!piece || piece.progress < 0 || piece.progress + dieValue > 56) {
      return { ok: false, error: 'Illegal move for this piece and die', state };
    }

    const fromProgress = piece.progress;
    const toProgress = fromProgress + dieValue;
    piece.progress = toProgress;
    next.diceUsed[dieIndex] = true;

    // Check captures on outer track (0..50)
    const captured = [];
    if (toProgress >= 0 && toProgress <= 50) {
      const trackIdx = Board.getTrackIndex(player.color, toProgress);
      if (!Board.isSafeTrackIndex(trackIdx)) {
        for (const oppPiece of other.pieces) {
          if (oppPiece.progress >= 0 && oppPiece.progress <= 50) {
            const oppTrackIdx = Board.getTrackIndex(other.color, oppPiece.progress);
            if (oppTrackIdx === trackIdx) {
              oppPiece.progress = -1;
              captured.push({
                playerIndex: otherIdx,
                color: other.color,
                pieceId: oppPiece.id,
                trackIndex: trackIdx,
              });
            }
          }
        }
      }
    }

    const reachedHome = toProgress === 56;
    const allHome = player.pieces.every((p) => p.progress === 56);

    if (allHome) {
      next.phase = 'GAME_OVER';
      next.winner = playerIdx;
      next.diceUsed = [true, true];
      next.lastEvent = {
        type: 'MOVE',
        playerIndex: playerIdx,
        color: player.color,
        pieceId,
        dieIndex,
        dieValue,
        fromProgress,
        toProgress,
        captured,
        reachedHome,
        won: true,
        turnChanged: false,
        bonusRollTriggered: false,
      };
      return { ok: true, state: next };
    }

    // Check if any remaining die can still be used
    const remainingActions = getLegalActions(next);
    let turnChanged = false;
    let bonusRollTriggered = false;
    let forfeitedUnusedDie = false;

    if (!remainingActions.hasAnyAction) {
      if (!next.diceUsed[0] || !next.diceUsed[1]) {
        forfeitedUnusedDie = true;
        next.diceUsed = [true, true];
      }
      next.phase = 'ROLL';
      if (next.bonusRoll) {
        // Sum was 10 -> player gets another chance!
        bonusRollTriggered = true;
        next.bonusRoll = false;
      } else {
        next.currentPlayerIndex = otherIdx;
        next.turnNumber += 1;
        turnChanged = true;
      }
    }

    next.lastEvent = {
      type: 'MOVE',
      playerIndex: playerIdx,
      color: player.color,
      pieceId,
      dieIndex,
      dieValue,
      fromProgress,
      toProgress,
      captured,
      reachedHome,
      won: false,
      forfeitedUnusedDie,
      turnChanged,
      bonusRollTriggered,
    };

    return { ok: true, state: next };
  }

  const LudoEngine = {
    rollFairDie,
    createInitialState,
    getLegalActions,
    applyRoll,
    applyUnlock,
    applyMove,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = LudoEngine;
  } else {
    root.LudoEngine = LudoEngine;
  }
})(typeof window !== 'undefined' ? window : globalThis);
