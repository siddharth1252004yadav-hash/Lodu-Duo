// Board geometry and coordinate mappings for 15x15 Ludo board.
// Works both in browser (window.LudoBoard) and Node/CommonJS for testing.

(function (root) {
  'use strict';

  const COLORS = ['red', 'green', 'yellow', 'blue'];

  const COLOR_META = {
    red: {
      name: 'Red',
      startIndex: 0,
      hex: '#ef4444',
      darkHex: '#b91c1c',
      lightHex: '#fee2e2',
      homeCoords: [
        [7, 1],
        [7, 2],
        [7, 3],
        [7, 4],
        [7, 5],
      ],
      finishCoord: [7, 6.2],
      baseSlots: [
        [1.5, 1.5],
        [1.5, 3.5],
        [3.5, 1.5],
        [3.5, 3.5],
      ],
    },
    green: {
      name: 'Green',
      startIndex: 13,
      hex: '#22c55e',
      darkHex: '#15803d',
      lightHex: '#dcfce7',
      homeCoords: [
        [1, 7],
        [2, 7],
        [3, 7],
        [4, 7],
        [5, 7],
      ],
      finishCoord: [6.2, 7],
      baseSlots: [
        [1.5, 10.5],
        [1.5, 12.5],
        [3.5, 10.5],
        [3.5, 12.5],
      ],
    },
    yellow: {
      name: 'Yellow',
      startIndex: 26,
      hex: '#eab308',
      darkHex: '#a16207',
      lightHex: '#fef9c3',
      homeCoords: [
        [7, 13],
        [7, 12],
        [7, 11],
        [7, 10],
        [7, 9],
      ],
      finishCoord: [7, 7.8],
      baseSlots: [
        [10.5, 10.5],
        [10.5, 12.5],
        [12.5, 10.5],
        [12.5, 12.5],
      ],
    },
    blue: {
      name: 'Blue',
      startIndex: 39,
      hex: '#3b82f6',
      darkHex: '#1d4ed8',
      lightHex: '#dbeafe',
      homeCoords: [
        [13, 7],
        [12, 7],
        [11, 7],
        [10, 7],
        [9, 7],
      ],
      finishCoord: [7.8, 7],
      baseSlots: [
        [10.5, 1.5],
        [10.5, 3.5],
        [12.5, 1.5],
        [12.5, 3.5],
      ],
    },
  };

  // 52 outer track cells [row, col] in clockwise order starting at Red's start (6, 1)
  const OUTER_TRACK = [
    // 0..4: Red arm top row (moving right)
    [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
    // 5..10: Top arm left col (moving up)
    [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
    // 11..12: Top turn
    [0, 7], [0, 8],
    // 13..17: Top arm right col (moving down)
    [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
    // 18..23: Right arm top row (moving right)
    [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
    // 24..25: Right turn
    [7, 14], [8, 14],
    // 26..30: Right arm bottom row (moving left)
    [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
    // 31..36: Bottom arm right col (moving down)
    [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
    // 37..38: Bottom turn
    [14, 7], [14, 6],
    // 39..43: Bottom arm left col (moving up)
    [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
    // 44..49: Left arm bottom row (moving left)
    [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
    // 50..51: Left turn
    [7, 0], [6, 0],
  ];

  // Safe houses: ONLY the start square near the home/base of each color.
  // No mid-track star safe houses (indices 8, 21, 34, 47 are intentionally unsafe).
  const SAFE_TRACK_INDICES = new Set([0, 13, 26, 39]);

  // Mapping from trackIndex -> color if it is that color's safe start square
  const START_SQUARE_COLOR = {
    0: 'red',
    13: 'green',
    26: 'yellow',
    39: 'blue',
  };

  function getTrackIndex(color, progress) {
    if (progress < 0 || progress > 50) return -1;
    const start = COLOR_META[color].startIndex;
    return (start + progress) % 52;
  }

  function isSafeTrackIndex(trackIndex) {
    return SAFE_TRACK_INDICES.has(trackIndex);
  }

  function getPieceCoord(color, pieceId, progress) {
    const meta = COLOR_META[color];
    if (progress === -1) {
      return meta.baseSlots[pieceId];
    }
    if (progress >= 0 && progress <= 50) {
      const idx = getTrackIndex(color, progress);
      return OUTER_TRACK[idx];
    }
    if (progress >= 51 && progress <= 55) {
      return meta.homeCoords[progress - 51];
    }
    // progress === 56 -> center home
    return meta.finishCoord;
  }

  const LudoBoard = {
    COLORS,
    COLOR_META,
    OUTER_TRACK,
    SAFE_TRACK_INDICES,
    START_SQUARE_COLOR,
    getTrackIndex,
    isSafeTrackIndex,
    getPieceCoord,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = LudoBoard;
  } else {
    root.LudoBoard = LudoBoard;
  }
})(typeof window !== 'undefined' ? window : globalThis);
