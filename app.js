(function () {
  'use strict';

  const Board = window.LudoBoard;
  const Engine = window.LudoEngine;
  const Sound = window.LudoSound;
  const Bot = window.LudoBot;
  const Network = window.LudoNetwork;

  // DOM References
  const lobbyView = document.getElementById('lobby-view');
  const gameView = document.getElementById('game-view');
  const connPill = document.getElementById('conn-pill');
  const connText = document.getElementById('conn-text');
  const btnRules = document.getElementById('btn-rules');
  const btnSound = document.getElementById('btn-sound');
  const btnLeave = document.getElementById('btn-leave');

  const inputName = document.getElementById('input-name');
  const btnCreateRoom = document.getElementById('btn-create-room');
  const hostWaitingBox = document.getElementById('host-waiting-box');
  const displayRoomCode = document.getElementById('display-room-code');
  const btnCopyCode = document.getElementById('btn-copy-code');
  const btnCopyLink = document.getElementById('btn-copy-link');
  const hostStatusText = document.getElementById('host-status-text');
  const btnCancelHost = document.getElementById('btn-cancel-host');

  const inputRoomCode = document.getElementById('input-room-code');
  const btnJoinRoom = document.getElementById('btn-join-room');
  const joinStatusText = document.getElementById('join-status-text');

  const btnPlayBot = document.getElementById('btn-play-bot');
  const btnPlayLocal = document.getElementById('btn-play-local');

  const boardCellsEl = document.getElementById('board-cells');
  const piecesLayerEl = document.getElementById('pieces-layer');
  const diePopoverEl = document.getElementById('die-popover');

  const turnBannerEl = document.getElementById('turn-banner');
  const dieBtn0 = document.getElementById('die-btn-0');
  const dieBtn1 = document.getElementById('die-btn-1');
  const dieFace0 = document.getElementById('die-face-0');
  const dieFace1 = document.getElementById('die-face-1');
  const diceSumValue = document.getElementById('dice-sum-value');
  const diceSumBadge = document.getElementById('dice-sum-badge');
  const btnRoll = document.getElementById('btn-roll');

  const chatPanel = document.getElementById('chat-panel');
  const roomTagBadge = document.getElementById('room-tag-badge');
  const chatMessagesEl = document.getElementById('chat-messages');
  const chatForm = document.getElementById('chat-form');
  const chatInput = document.getElementById('chat-input');

  const turnCounterEl = document.getElementById('turn-counter');
  const moveLogEl = document.getElementById('move-log');

  const winModal = document.getElementById('win-modal');
  const winTitle = document.getElementById('win-title');
  const winSubtitle = document.getElementById('win-subtitle');
  const btnRematch = document.getElementById('btn-rematch');
  const btnWinLobby = document.getElementById('btn-win-lobby');
  const rematchStatusEl = document.getElementById('rematch-status');

  const toastEl = document.getElementById('toast');

  // App State
  let gameState = null;
  let localPlayerIndex = 0; // 0 = Host/P1, 1 = Guest/P2 (in 'local' mode, both are local)
  let selectedDieIndex = null;
  let isRollingAnim = false;
  let isAutoStepping = false;
  let botTimer = null;
  let toastTimer = null;
  let rematchRequestedByMe = false;
  let rematchRequestedByPeer = false;

  const net = new Network({
    onStatus: handleNetworkStatus,
    onMessage: handleNetworkMessage,
    onLatency: (ms) => {
      if (net.isConnected()) {
        connText.textContent = `Online · ${ms}ms`;
      }
    },
    onError: (errMsg) => {
      showToast(errMsg, 4500);
      if (lobbyView && !lobbyView.classList.contains('hidden')) {
        hostStatusText.textContent = errMsg;
        joinStatusText.textContent = errMsg;
        joinStatusText.classList.remove('hidden');
      }
    },
  });

  // Pip layouts in a 3x3 grid (indices 0..8)
  const DIE_PIPS = {
    1: [4],
    2: [0, 8],
    3: [0, 4, 8],
    4: [0, 2, 6, 8],
    5: [0, 2, 4, 6, 8],
    6: [0, 2, 3, 5, 6, 8],
  };

  function renderDieFace(el, val) {
    const pips = DIE_PIPS[val] || DIE_PIPS[1];
    el.innerHTML = '';
    for (let i = 0; i < 9; i++) {
      const cell = document.createElement('span');
      if (pips.includes(i)) {
        cell.className = 'pip';
      }
      el.appendChild(cell);
    }
    el.dataset.value = String(val);
  }

  function showToast(msg, duration = 2800) {
    toastEl.textContent = msg;
    toastEl.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.add('hidden');
    }, duration);
  }

  function getSelectedColorPair() {
    const checked = document.querySelector('input[name="color-pair"]:checked');
    return checked ? checked.value : 'red';
  }

  function getLocalName() {
    return (inputName.value || '').trim() || 'Player';
  }

  // --- Board DOM Construction ---
  function buildBoardDOM(activeColors = ['red', 'yellow']) {
    boardCellsEl.innerHTML = '';
    const occupied = new Set();

    // Helper to mark 15x15 cells occupied by bases or center
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 6; c++) occupied.add(`${r},${c}`);
      for (let c = 9; c < 15; c++) occupied.add(`${r},${c}`);
    }
    for (let r = 9; r < 15; r++) {
      for (let c = 0; c < 6; c++) occupied.add(`${r},${c}`);
      for (let c = 9; c < 15; c++) occupied.add(`${r},${c}`);
    }
    for (let r = 6; r <= 8; r++) {
      for (let c = 6; c <= 8; c++) occupied.add(`${r},${c}`);
    }

    // 4 Corner Bases
    for (const color of Board.COLORS) {
      const base = document.createElement('div');
      const isActive = activeColors.includes(color);
      base.className = `base-quad ${color}${isActive ? '' : ' inactive-corner'}`;
      const inner = document.createElement('div');
      inner.className = 'base-inner';
      for (let i = 0; i < 4; i++) {
        const ring = document.createElement('div');
        ring.className = 'base-slot-ring';
        inner.appendChild(ring);
      }
      base.appendChild(inner);
      boardCellsEl.appendChild(base);
    }

    // Center 3x3 Home
    const center = document.createElement('div');
    center.className = 'center-home';
    center.innerHTML = `
      <svg viewBox="0 0 100 100" aria-label="Center Home">
        <polygon points="0,0 50,50 0,100" fill="#ef4444" stroke="#0f172a" stroke-width="1.2"/>
        <polygon points="0,0 100,0 50,50" fill="#22c55e" stroke="#0f172a" stroke-width="1.2"/>
        <polygon points="100,0 100,100 50,50" fill="#eab308" stroke="#0f172a" stroke-width="1.2"/>
        <polygon points="0,100 50,50 100,100" fill="#3b82f6" stroke="#0f172a" stroke-width="1.2"/>
        <circle cx="50" cy="50" r="14" fill="#ffffff" stroke="#0f172a" stroke-width="1.5"/>
        <text x="50" y="53.5" text-anchor="middle" font-size="9" font-weight="800" fill="#0f172a">HOME</text>
      </svg>
    `;
    boardCellsEl.appendChild(center);

    // Build lookup for outer track cells and home columns
    const trackCoordMap = new Map();
    Board.OUTER_TRACK.forEach(([r, c], idx) => {
      trackCoordMap.set(`${r},${c}`, idx);
    });

    const homeCoordMap = new Map();
    for (const color of Board.COLORS) {
      Board.COLOR_META[color].homeCoords.forEach(([r, c]) => {
        homeCoordMap.set(`${r},${c}`, color);
      });
    }

    const turnArrowMap = {
      50: { color: 'red', symbol: '→' },
      11: { color: 'green', symbol: '↓' },
      24: { color: 'yellow', symbol: '←' },
      37: { color: 'blue', symbol: '↑' },
    };

    for (let r = 0; r < 15; r++) {
      for (let c = 0; c < 15; c++) {
        const key = `${r},${c}`;
        if (occupied.has(key)) continue;

        const cell = document.createElement('div');
        cell.style.gridRow = String(r + 1);
        cell.style.gridColumn = String(c + 1);

        if (homeCoordMap.has(key)) {
          const color = homeCoordMap.get(key);
          cell.className = `cell home-col ${color}`;
        } else {
          const trackIdx = trackCoordMap.get(key);
          cell.className = 'cell track-cell';

          if (Board.SAFE_TRACK_INDICES.has(trackIdx)) {
            const safeColor = Board.START_SQUARE_COLOR[trackIdx];
            cell.classList.add('safe-start', safeColor);
            cell.title = `${Board.COLOR_META[safeColor].name} Safe House (Start Square — Only safe square on track)`;
            const star = document.createElement('span');
            star.className = 'safe-icon';
            star.textContent = '★';
            cell.appendChild(star);
          } else if (turnArrowMap[trackIdx]) {
            const info = turnArrowMap[trackIdx];
            const arrow = document.createElement('span');
            arrow.className = `turn-arrow ${info.color}`;
            arrow.textContent = info.symbol;
            cell.appendChild(arrow);
          }
        }

        boardCellsEl.appendChild(cell);
      }
    }
  }

  // --- Piece Layer Management ---
  function ensurePieceElements() {
    piecesLayerEl.innerHTML = '';
    if (!gameState) return;

    gameState.players.forEach((player, pIdx) => {
      player.pieces.forEach((piece) => {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = `piece-token ${player.color}`;
        el.dataset.playerIndex = String(pIdx);
        el.dataset.pieceId = String(piece.id);
        el.title = `${player.name} · Piece ${piece.id + 1}`;
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          onPieceClicked(pIdx, piece.id, el);
        });
        piecesLayerEl.appendChild(el);
      });
    });
  }

  function updatePiecesPositionAndState() {
    if (!gameState) return;
    hidePopover();

    const isMyTurn = canLocalPlayerAct();
    const legal = isMyTurn ? Engine.getLegalActions(gameState) : null;

    // Group pieces by visual grid coord key to apply neat stacking offsets
    const coordGroups = new Map();
    gameState.players.forEach((player, pIdx) => {
      player.pieces.forEach((piece) => {
        const [r, c] = Board.getPieceCoord(player.color, piece.id, piece.progress);
        const key = `${r.toFixed(2)},${c.toFixed(2)}`;
        if (!coordGroups.has(key)) coordGroups.set(key, []);
        coordGroups.get(key).push({ pIdx, pieceId: piece.id, r, c, progress: piece.progress });
      });
    });

    const stackOffsets = [
      [-1.15, -1.15],
      [1.15, -1.15],
      [-1.15, 1.15],
      [1.15, 1.15],
      [0, -1.5],
      [0, 1.5],
      [-1.5, 0],
      [1.5, 0],
    ];

    coordGroups.forEach((group) => {
      group.forEach((item, idx) => {
        const el = piecesLayerEl.querySelector(
          `.piece-token[data-player-index="${item.pIdx}"][data-piece-id="${item.pieceId}"]`
        );
        if (!el) return;

        let leftPct = ((item.c + 0.5) / 15) * 100;
        let topPct = ((item.r + 0.5) / 15) * 100;

        if (group.length > 1) {
          const [ox, oy] = stackOffsets[idx % stackOffsets.length];
          leftPct += ox;
          topPct += oy;
        }

        el.style.left = `${leftPct}%`;
        el.style.top = `${topPct}%`;

        el.classList.toggle('finished', item.progress === 56);
        el.classList.remove('selectable', 'unlockable');

        if (isMyTurn && item.pIdx === gameState.currentPlayerIndex && legal) {
          if (legal.canUnlock && legal.unlockPieceIds.includes(item.pieceId)) {
            el.classList.add('selectable', 'unlockable');
          } else if (legal.movesByPiece[item.pieceId]) {
            const opts = legal.movesByPiece[item.pieceId];
            if (
              selectedDieIndex === null ||
              (selectedDieIndex === 0 && opts.die0 !== null) ||
              (selectedDieIndex === 1 && opts.die1 !== null)
            ) {
              el.classList.add('selectable');
            }
          }
        }
      });
    });
  }

  function canLocalPlayerAct() {
    if (!gameState || gameState.phase === 'GAME_OVER' || isRollingAnim || isAutoStepping) return false;
    const current = gameState.players[gameState.currentPlayerIndex];
    if (current.isBot) return false;
    if (gameState.mode === 'local') return true;
    return gameState.currentPlayerIndex === localPlayerIndex;
  }

  // --- Popover for choosing Die 1 vs Die 2 vs Both ---
  function hidePopover() {
    diePopoverEl.classList.add('hidden');
    diePopoverEl.innerHTML = '';
  }

  function showDiePopover(pieceEl, pieceId, opts) {
    diePopoverEl.innerHTML = '';
    const [d0, d1] = gameState.dice;

    const btn0 = document.createElement('button');
    btn0.type = 'button';
    btn0.textContent = `+Die 1 (${d0})`;
    btn0.addEventListener('click', (e) => {
      e.stopPropagation();
      hidePopover();
      triggerMove(pieceId, 0);
    });
    diePopoverEl.appendChild(btn0);

    const btn1 = document.createElement('button');
    btn1.type = 'button';
    btn1.textContent = `+Die 2 (${d1})`;
    btn1.addEventListener('click', (e) => {
      e.stopPropagation();
      hidePopover();
      triggerMove(pieceId, 1);
    });
    diePopoverEl.appendChild(btn1);

    const piece = gameState.players[gameState.currentPlayerIndex].pieces.find(
      (p) => p.id === pieceId
    );
    if (piece && piece.progress + d0 + d1 <= 56) {
      const btnBoth = document.createElement('button');
      btnBoth.type = 'button';
      btnBoth.className = 'both-btn';
      btnBoth.textContent = `+Both (${d0 + d1})`;
      btnBoth.addEventListener('click', (e) => {
        e.stopPropagation();
        hidePopover();
        triggerMoveBoth(pieceId);
      });
      diePopoverEl.appendChild(btnBoth);
    }

    diePopoverEl.style.left = pieceEl.style.left;
    diePopoverEl.style.top = pieceEl.style.top;
    diePopoverEl.classList.remove('hidden');
  }

  document.addEventListener('click', () => hidePopover());

  // --- Player Interaction Handlers ---
  function onPieceClicked(pIdx, pieceId, pieceEl) {
    if (!canLocalPlayerAct()) return;
    if (pIdx !== gameState.currentPlayerIndex) return;
    if (gameState.phase !== 'MOVE') return;

    const legal = Engine.getLegalActions(gameState);

    if (legal.canUnlock && legal.unlockPieceIds.includes(pieceId)) {
      triggerUnlock(pieceId);
      return;
    }

    const opts = legal.movesByPiece[pieceId];
    if (!opts) return;

    const can0 = opts.die0 !== null;
    const can1 = opts.die1 !== null;

    if (selectedDieIndex === 0 && can0) {
      triggerMove(pieceId, 0);
      return;
    }
    if (selectedDieIndex === 1 && can1) {
      triggerMove(pieceId, 1);
      return;
    }

    if (can0 && !can1) {
      triggerMove(pieceId, 0);
    } else if (can1 && !can0) {
      triggerMove(pieceId, 1);
    } else if (can0 && can1) {
      if (gameState.dice[0] === gameState.dice[1]) {
        triggerMove(pieceId, 0);
      } else {
        showDiePopover(pieceEl, pieceId, opts);
      }
    }
  }

  function triggerRoll() {
    if (!canLocalPlayerAct() || gameState.phase !== 'ROLL') return;

    if (gameState.mode === 'online' && net.role === 'guest') {
      net.send({ type: 'ACTION_ROLL' });
      btnRoll.disabled = true;
      return;
    }

    const d0 = Engine.rollFairDie();
    const d1 = Engine.rollFairDie();
    executeHostRoll(d0, d1);
  }

  function triggerUnlock(pieceId) {
    if (gameState.mode === 'online' && net.role === 'guest') {
      net.send({ type: 'ACTION_UNLOCK', pieceId });
      return;
    }
    executeHostUnlock(pieceId);
  }

  function triggerMove(pieceId, dieIndex) {
    if (gameState.mode === 'online' && net.role === 'guest') {
      net.send({ type: 'ACTION_MOVE', pieceId, dieIndex });
      return;
    }
    executeHostMove(pieceId, dieIndex);
  }

  function triggerMoveBoth(pieceId) {
    if (gameState.mode === 'online' && net.role === 'guest') {
      net.send({ type: 'ACTION_MOVE_BOTH', pieceId });
      return;
    }
    executeHostMoveBoth(pieceId);
  }

  // --- Authoritative Execution (Local, Bot, or Online Host) ---
  function executeHostRoll(d0, d1) {
    isRollingAnim = true;
    dieFace0.classList.add('rolling');
    dieFace1.classList.add('rolling');
    btnRoll.disabled = true;
    Sound.playRoll();

    // Quick visual dice tumble before settling
    let ticks = 0;
    const tumble = setInterval(() => {
      renderDieFace(dieFace0, Math.floor(Math.random() * 6) + 1);
      renderDieFace(dieFace1, Math.floor(Math.random() * 6) + 1);
      ticks++;
      if (ticks >= 5) {
        clearInterval(tumble);
        dieFace0.classList.remove('rolling');
        dieFace1.classList.remove('rolling');
        isRollingAnim = false;

        const res = Engine.applyRoll(gameState, d0, d1);
        if (res.ok) {
          applyNewState(res.state, true);
        }
      }
    }, 65);
  }

  function executeHostUnlock(pieceId) {
    const res = Engine.applyUnlock(gameState, pieceId);
    if (res.ok) {
      applyNewState(res.state, true);
    }
  }

  function executeHostMove(pieceId, dieIndex) {
    const res = Engine.applyMove(gameState, pieceId, dieIndex);
    if (res.ok) {
      applyNewState(res.state, true);
    }
  }

  function executeHostMoveBoth(pieceId) {
    const res1 = Engine.applyMove(gameState, pieceId, 0);
    if (!res1.ok) return;
    if (
      res1.state.phase === 'MOVE' &&
      !res1.state.diceUsed[1] &&
      res1.state.players[res1.state.currentPlayerIndex].pieces[pieceId].progress +
        res1.state.dice[1] <=
        56
    ) {
      isAutoStepping = true;
      applyNewState(res1.state, true);
      setTimeout(() => {
        isAutoStepping = false;
        const res2 = Engine.applyMove(gameState, pieceId, 1);
        if (res2.ok) {
          applyNewState(res2.state, true);
        }
      }, 240);
    } else {
      applyNewState(res1.state, true);
    }
  }

  function applyNewState(newState, broadcast = false) {
    gameState = newState;
    selectedDieIndex = null;

    if (broadcast && gameState.mode === 'online' && net.role === 'host') {
      net.send({ type: 'STATE_SYNC', state: gameState });
    }

    handleEventFeedback(gameState.lastEvent);
    renderHUD();
    updatePiecesPositionAndState();
    scheduleBotIfNeeded();
  }

  function handleEventFeedback(ev) {
    if (!ev) return;
    const p = gameState.players[ev.playerIndex];
    if (!p) return;

    if (ev.type === 'ROLL') {
      if (ev.bonusRoll && ev.autoSkipped) {
        Sound.playBonusTen();
        addLog(p.color, `${p.name} rolled ${ev.dice[0]} + ${ev.dice[1]} = 10! No moves, bonus roll!`);
        showToast(`${p.name} rolled Sum 10! Bonus roll!`);
      } else if (ev.autoSkipped) {
        addLog(p.color, `${p.name} rolled ${ev.dice[0]} + ${ev.dice[1]} (${ev.sum}) — no valid moves.`);
        showToast(`${p.name} has no valid moves.`);
      } else if (ev.bonusRoll) {
        Sound.playBonusTen();
        addLog(p.color, `${p.name} rolled ${ev.dice[0]} + ${ev.dice[1]} = 10! (Bonus roll earned)`);
      } else if (ev.sum === 7) {
        addLog(p.color, `${p.name} rolled ${ev.dice[0]} + ${ev.dice[1]} = 7! (Can unlock a piece)`);
      } else {
        addLog(p.color, `${p.name} rolled ${ev.dice[0]} + ${ev.dice[1]} (${ev.sum}).`);
      }
    } else if (ev.type === 'UNLOCK') {
      Sound.playUnlock();
      addLog(p.color, `${p.name} used Sum 7 to unlock Piece #${ev.pieceId + 1}!`);
    } else if (ev.type === 'MOVE') {
      if (ev.captured && ev.captured.length > 0) {
        Sound.playCapture();
        addLog(
          p.color,
          `${p.name} moved Piece #${ev.pieceId + 1} by ${ev.dieValue} and CAPTURED ${ev.captured.length} opponent piece!`
        );
        showToast(`${p.name} captured an opponent piece!`);
      } else if (ev.reachedHome) {
        Sound.playHome();
        addLog(p.color, `${p.name} got Piece #${ev.pieceId + 1} into HOME! (+${ev.dieValue})`);
      } else {
        Sound.playStep();
        addLog(p.color, `${p.name} moved Piece #${ev.pieceId + 1} by ${ev.dieValue}.`);
      }

      if (ev.bonusRollTriggered) {
        Sound.playBonusTen();
        addLog(p.color, `Sum 10 Bonus! ${p.name} rolls again!`);
        showToast(`Sum 10 Bonus! ${p.name} gets another chance!`);
      }
      if (ev.won) {
        Sound.playWin();
        showVictoryModal(ev.playerIndex);
      }
    }
  }

  function addLog(color, text) {
    const li = document.createElement('li');
    li.className = color;
    li.textContent = text;
    moveLogEl.prepend(li);
    while (moveLogEl.children.length > 40) {
      moveLogEl.removeChild(moveLogEl.lastChild);
    }
  }

  // --- HUD Rendering ---
  function renderHUD() {
    if (!gameState) return;

    gameState.players.forEach((p, idx) => {
      const card = document.getElementById(`player-card-${idx}`);
      const swatch = document.getElementById(`p${idx}-swatch`);
      const nameEl = document.getElementById(`p${idx}-name`);
      const metaEl = document.getElementById(`p${idx}-meta`);

      swatch.className = `player-swatch ${p.color}`;
      const homeCount = p.pieces.filter((pc) => pc.progress === 56).length;
      const isYou =
        gameState.mode === 'online' && idx === localPlayerIndex ? ' (You)' : '';
      nameEl.textContent = `${p.name}${isYou}`;
      metaEl.textContent = `Home: ${homeCount} / 4`;

      card.classList.toggle(
        'active-turn',
        gameState.phase !== 'GAME_OVER' && gameState.currentPlayerIndex === idx
      );
    });

    turnCounterEl.textContent = `Turn ${gameState.turnNumber}`;

    // Dice display
    const [d0, d1] = gameState.dice;
    const [u0, u1] = gameState.diceUsed;
    renderDieFace(dieFace0, d0 || 1);
    renderDieFace(dieFace1, d1 || 1);

    const hasRolled = d0 > 0 && d1 > 0;
    const sum = hasRolled ? d0 + d1 : 0;
    diceSumValue.textContent = hasRolled ? String(sum) : '-';

    diceSumBadge.className = 'sum-badge hidden';
    if (hasRolled && sum === 7) {
      diceSumBadge.textContent = 'UNLOCK 7';
      diceSumBadge.className = 'sum-badge seven';
    } else if (hasRolled && sum === 10) {
      diceSumBadge.textContent = 'BONUS 10';
      diceSumBadge.className = 'sum-badge ten';
    }

    dieBtn0.classList.toggle('used', !hasRolled || u0 || gameState.phase === 'ROLL');
    dieBtn1.classList.toggle('used', !hasRolled || u1 || gameState.phase === 'ROLL');
    dieBtn0.classList.toggle('selected', selectedDieIndex === 0);
    dieBtn1.classList.toggle('selected', selectedDieIndex === 1);
    dieBtn0.disabled = !canLocalPlayerAct() || gameState.phase !== 'MOVE' || u0;
    dieBtn1.disabled = !canLocalPlayerAct() || gameState.phase !== 'MOVE' || u1;

    // Roll button & Banner
    const activePlayer = gameState.players[gameState.currentPlayerIndex];
    const myTurn = canLocalPlayerAct();
    turnBannerEl.className = 'turn-banner';

    if (gameState.phase === 'GAME_OVER') {
      const winner = gameState.players[gameState.winner];
      turnBannerEl.textContent = `${winner.name} wins the game!`;
      btnRoll.disabled = true;
      btnRoll.classList.remove('bonus-ready');
      btnRoll.textContent = 'GAME OVER';
    } else if (gameState.phase === 'ROLL') {
      const isBonus =
        gameState.lastEvent &&
        (gameState.lastEvent.bonusRollTriggered ||
          (gameState.lastEvent.bonusRoll && gameState.lastEvent.autoSkipped));
      if (isBonus) {
        turnBannerEl.classList.add('bonus');
      }
      turnBannerEl.textContent = myTurn
        ? isBonus
          ? 'Sum 10 Bonus! Roll 2 Dice again!'
          : `${activePlayer.name}'s turn — Roll 2 Dice!`
        : `Waiting for ${activePlayer.name} to roll...`;

      btnRoll.disabled = !myTurn;
      btnRoll.classList.toggle('bonus-ready', Boolean(isBonus && myTurn));
      btnRoll.textContent = isBonus ? 'ROLL BONUS TURN!' : 'ROLL 2 DICE';
    } else {
      // MOVE phase
      btnRoll.disabled = true;
      btnRoll.classList.remove('bonus-ready');
      btnRoll.textContent = 'SELECT A PIECE';

      const legal = Engine.getLegalActions(gameState);
      if (myTurn) {
        if (legal.canUnlock) {
          turnBannerEl.classList.add('unlock');
          turnBannerEl.textContent =
            'Sum is 7! Click a piece in Base to unlock, or move a piece on track.';
        } else if (selectedDieIndex !== null) {
          turnBannerEl.textContent = `Die ${selectedDieIndex + 1} (${gameState.dice[selectedDieIndex]}) selected — click a glowing piece.`;
        } else {
          const rem = [];
          if (!u0) rem.push(`Die 1 (${d0})`);
          if (!u1) rem.push(`Die 2 (${d1})`);
          turnBannerEl.textContent = `Click a glowing piece to move (${rem.join(' or ')}).`;
        }
      } else {
        turnBannerEl.textContent = `${activePlayer.name} is choosing a move...`;
      }
    }
  }

  // Die Selection Buttons
  dieBtn0.addEventListener('click', () => {
    if (!canLocalPlayerAct() || gameState.phase !== 'MOVE' || gameState.diceUsed[0]) return;
    selectedDieIndex = selectedDieIndex === 0 ? null : 0;
    renderHUD();
    updatePiecesPositionAndState();
  });

  dieBtn1.addEventListener('click', () => {
    if (!canLocalPlayerAct() || gameState.phase !== 'MOVE' || gameState.diceUsed[1]) return;
    selectedDieIndex = selectedDieIndex === 1 ? null : 1;
    renderHUD();
    updatePiecesPositionAndState();
  });

  btnRoll.addEventListener('click', triggerRoll);

  // --- Bot Loop ---
  function scheduleBotIfNeeded() {
    clearTimeout(botTimer);
    if (!gameState || gameState.phase === 'GAME_OVER') return;
    const current = gameState.players[gameState.currentPlayerIndex];
    if (!current.isBot) return;

    botTimer = setTimeout(() => {
      if (!gameState || gameState.phase === 'GAME_OVER') return;
      if (gameState.phase === 'ROLL') {
        executeHostRoll(Engine.rollFairDie(), Engine.rollFairDie());
      } else if (gameState.phase === 'MOVE') {
        const action = Bot.chooseBestAction(gameState);
        if (!action) return;
        if (action.type === 'UNLOCK') {
          executeHostUnlock(action.pieceId);
        } else {
          executeHostMove(action.pieceId, action.dieIndex);
        }
      }
    }, 650);
  }

  // --- Start Match Helpers ---
  function enterGameView(state, playerIndex) {
    gameState = state;
    localPlayerIndex = playerIndex;
    selectedDieIndex = null;
    rematchRequestedByMe = false;
    rematchRequestedByPeer = false;
    winModal.classList.add('hidden');
    rematchStatusEl.classList.add('hidden');
    moveLogEl.innerHTML = '';

    buildBoardDOM(state.players.map((p) => p.color));
    ensurePieceElements();

    lobbyView.classList.add('hidden');
    gameView.classList.remove('hidden');
    btnLeave.classList.remove('hidden');

    if (state.mode === 'online') {
      chatPanel.classList.remove('hidden');
      roomTagBadge.textContent = `ROOM: ${net.roomCode}`;
      connPill.classList.remove('hidden');
    } else {
      chatPanel.classList.add('hidden');
      connPill.classList.add('hidden');
    }

    addLog(state.players[0].color, 'Match started! Sum 7 unlocks · Sum 10 gives another roll.');
    renderHUD();
    updatePiecesPositionAndState();
    scheduleBotIfNeeded();
  }

  function leaveToLobby() {
    clearTimeout(botTimer);
    net.disconnect();
    gameState = null;
    winModal.classList.add('hidden');
    gameView.classList.add('hidden');
    lobbyView.classList.remove('hidden');
    btnLeave.classList.add('hidden');
    connPill.classList.add('hidden');
    hostWaitingBox.classList.add('hidden');
    btnCreateRoom.disabled = false;
    joinStatusText.classList.add('hidden');
    chatMessagesEl.innerHTML = '';
  }

  // --- Lobby Actions ---
  btnPlayBot.addEventListener('click', () => {
    const state = Engine.createInitialState({
      mode: 'bot',
      p1Color: getSelectedColorPair(),
      p1Name: getLocalName(),
      p2Name: 'Ludo Bot',
    });
    enterGameView(state, 0);
  });

  btnPlayLocal.addEventListener('click', () => {
    const state = Engine.createInitialState({
      mode: 'local',
      p1Color: getSelectedColorPair(),
      p1Name: getLocalName(),
      p2Name: 'Player 2',
    });
    enterGameView(state, 0);
  });

  btnCreateRoom.addEventListener('click', () => {
    const name = getLocalName();
    const code = net.createRoom(name);
    displayRoomCode.textContent = code;
    hostWaitingBox.classList.remove('hidden');
    btnCreateRoom.disabled = true;
    hostStatusText.textContent = 'Creating online room...';
  });

  btnCancelHost.addEventListener('click', () => {
    net.disconnect();
    hostWaitingBox.classList.add('hidden');
    btnCreateRoom.disabled = false;
    connPill.classList.add('hidden');
  });

  btnCopyCode.addEventListener('click', () => {
    const code = displayRoomCode.textContent.trim();
    navigator.clipboard?.writeText(code).then(
      () => showToast(`Copied room code: ${code}`),
      () => showToast(`Room code: ${code}`)
    );
  });

  btnCopyLink.addEventListener('click', () => {
    const code = displayRoomCode.textContent.trim();
    if (window.location.protocol.startsWith('http')) {
      const url = `${window.location.origin}${window.location.pathname}?room=${code}`;
      navigator.clipboard?.writeText(url).then(
        () => showToast('Invite link copied! Share it with your friend.'),
        () => showToast(`Share room code: ${code}`)
      );
    } else {
      navigator.clipboard?.writeText(code).catch(() => {});
      showToast(`Local file mode: share Room Code "${code}" (or host on Netlify/GitHub Pages for 1-click links).`, 4200);
    }
  });

  btnJoinRoom.addEventListener('click', () => {
    const code = inputRoomCode.value.trim().toUpperCase();
    if (code.length < 4) {
      showToast('Enter a valid Room Code.');
      return;
    }
    joinStatusText.textContent = `Connecting to room ${code}...`;
    joinStatusText.classList.remove('hidden');
    net.joinRoom(code, getLocalName());
  });

  inputRoomCode.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') btnJoinRoom.click();
  });

  btnLeave.addEventListener('click', leaveToLobby);
  btnWinLobby.addEventListener('click', leaveToLobby);

  // --- Online Network Handlers ---
  function handleNetworkStatus(status, detail) {
    connPill.classList.remove('hidden', 'connected', 'waiting', 'disconnected');
    connPill.classList.add(status);
    connText.textContent =
      status === 'connected'
        ? 'Online'
        : status === 'waiting'
        ? `Waiting (${net.roomCode})`
        : status === 'connecting'
        ? 'Connecting...'
        : 'Disconnected';

    if (status === 'waiting') {
      hostStatusText.textContent = detail;
    } else if (status === 'disconnected' && gameState && gameState.mode === 'online') {
      showToast('Opponent disconnected. Waiting to see if they reconnect...', 4000);
    }
  }

  function handleNetworkMessage(msg) {
    if (net.role === 'host') {
      if (msg.type === 'HELLO') {
        const guestName = (msg.name || 'Opponent').slice(0, 18);
        if (!gameState) {
          const state = Engine.createInitialState({
            mode: 'online',
            p1Color: getSelectedColorPair(),
            p1Name: getLocalName(),
            p2Name: guestName,
          });
          enterGameView(state, 0);
        } else {
          // Guest reconnected mid-match
          gameState.players[1].name = guestName;
          renderHUD();
        }
        net.send({ type: 'WELCOME', state: gameState, roomCode: net.roomCode });
        showToast(`${guestName} joined the room!`);
      } else if (msg.type === 'ACTION_ROLL') {
        if (gameState && gameState.currentPlayerIndex === 1 && gameState.phase === 'ROLL') {
          executeHostRoll(Engine.rollFairDie(), Engine.rollFairDie());
        }
      } else if (msg.type === 'ACTION_UNLOCK') {
        if (gameState && gameState.currentPlayerIndex === 1 && gameState.phase === 'MOVE') {
          executeHostUnlock(msg.pieceId);
        }
      } else if (msg.type === 'ACTION_MOVE') {
        if (gameState && gameState.currentPlayerIndex === 1 && gameState.phase === 'MOVE') {
          executeHostMove(msg.pieceId, msg.dieIndex);
        }
      } else if (msg.type === 'ACTION_MOVE_BOTH') {
        if (gameState && gameState.currentPlayerIndex === 1 && gameState.phase === 'MOVE') {
          executeHostMoveBoth(msg.pieceId);
        }
      }
    } else if (net.role === 'guest') {
      if (msg.type === 'WELCOME') {
        enterGameView(msg.state, 1);
        showToast('Connected to match!');
      } else if (msg.type === 'STATE_SYNC') {
        if (msg.state.lastEvent && msg.state.lastEvent.type === 'ROLL') {
          Sound.playRoll();
        }
        applyNewState(msg.state, false);
      }
    }

    // Bidirectional Chat & Rematch
    if (msg.type === 'CHAT') {
      appendChatMessage(msg.senderName, msg.text);
    } else if (msg.type === 'REMATCH_REQUEST') {
      rematchRequestedByPeer = true;
      if (rematchRequestedByMe) {
        startRematchAsHostOrWait();
      } else {
        rematchStatusEl.textContent = 'Opponent wants a rematch! Click Play Again to accept.';
        rematchStatusEl.classList.remove('hidden');
      }
    } else if (msg.type === 'REMATCH_START' && net.role === 'guest') {
      enterGameView(msg.state, 1);
      showToast('Rematch started!');
    }
  }

  // --- Chat ---
  function appendChatMessage(sender, text) {
    const div = document.createElement('div');
    div.className = 'chat-msg';
    const strong = document.createElement('strong');
    strong.textContent = `${sender}: `;
    const span = document.createElement('span');
    span.textContent = text;
    div.appendChild(strong);
    div.appendChild(span);
    chatMessagesEl.appendChild(div);
    chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
  }

  function sendChat(text) {
    const clean = text.trim();
    if (!clean || !gameState || gameState.mode !== 'online') return;
    const senderName = gameState.players[localPlayerIndex].name;
    appendChatMessage(senderName, clean);
    net.send({ type: 'CHAT', senderName, text: clean });
  }

  chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    sendChat(chatInput.value);
    chatInput.value = '';
  });

  document.querySelectorAll('.emote-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      sendChat(btn.dataset.emote || '');
    });
  });

  // --- Victory & Rematch ---
  function showVictoryModal(winnerIdx) {
    const winner = gameState.players[winnerIdx];
    winTitle.textContent = `${winner.name} Wins!`;
    winSubtitle.textContent = `${Board.COLOR_META[winner.color].name} got all 4 pieces home first!`;
    winModal.classList.remove('hidden');
  }

  function startRematchAsHostOrWait() {
    if (net.role === 'host') {
      const fresh = Engine.createInitialState({
        mode: 'online',
        p1Color: gameState.players[0].color,
        p1Name: gameState.players[0].name,
        p2Name: gameState.players[1].name,
      });
      net.send({ type: 'REMATCH_START', state: fresh });
      enterGameView(fresh, 0);
    }
  }

  btnRematch.addEventListener('click', () => {
    if (!gameState) return;
    if (gameState.mode !== 'online') {
      const fresh = Engine.createInitialState({
        mode: gameState.mode,
        p1Color: gameState.players[0].color,
        p1Name: gameState.players[0].name,
        p2Name: gameState.players[1].name,
      });
      enterGameView(fresh, 0);
      return;
    }

    rematchRequestedByMe = true;
    net.send({ type: 'REMATCH_REQUEST' });
    if (rematchRequestedByPeer) {
      startRematchAsHostOrWait();
    } else {
      rematchStatusEl.textContent = 'Rematch requested — waiting for opponent...';
      rematchStatusEl.classList.remove('hidden');
    }
  });

  // --- Modals & Sound Toggle ---
  btnRules.addEventListener('click', () => {
    document.getElementById('rules-modal').classList.remove('hidden');
  });

  document.querySelectorAll('[data-close-modal]').forEach((el) => {
    el.addEventListener('click', () => {
      document.getElementById(el.dataset.closeModal).classList.add('hidden');
    });
  });

  btnSound.addEventListener('click', () => {
    Sound.enabled = !Sound.enabled;
    btnSound.textContent = Sound.enabled ? 'Sound: On' : 'Sound: Off';
  });

  // --- Init: Check URL ?room=CODE and optional Socket.IO relay ---
  function init() {
    renderDieFace(dieFace0, 3);
    renderDieFace(dieFace1, 4);

    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    if (roomParam) {
      inputRoomCode.value = roomParam.toUpperCase().replace(/[^A-Z0-9]/g, '');
      showToast(`Room code "${inputRoomCode.value}" loaded — enter your name and click Join Room!`);
    }

    // If served from the optional Node.js server, load Socket.IO client automatically
    if (window.location.protocol.startsWith('http')) {
      fetch('/socket.io/socket.io.js', { method: 'HEAD' })
        .then((res) => {
          if (res.ok) {
            const s = document.createElement('script');
            s.src = '/socket.io/socket.io.js';
            document.head.appendChild(s);
          }
        })
        .catch(() => {});
    }
  }

  init();
})();
