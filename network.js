// Online 1v1 Multiplayer transport using PeerJS (WebRTC DataChannel)
// with optional Socket.IO relay support when served by the Node.js server.

(function (root) {
  'use strict';

  const PEER_PREFIX = 'ludo2dice-room-';
  const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  function generateRoomCode(len = 6) {
    let code = '';
    for (let i = 0; i < len; i++) {
      code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    return code;
  }

  class OnlineNetwork {
    constructor(handlers = {}) {
      this.handlers = handlers; // { onStatus, onMessage, onLatency, onError }
      this.peer = null;
      this.conn = null;
      this.socket = null;
      this.transport = null; // 'peerjs' | 'socketio'
      this.role = null; // 'host' | 'guest'
      this.roomCode = null;
      this.pingTimer = null;
      this.lastPingSent = 0;
    }

    _emitStatus(status, detail = '') {
      if (this.handlers.onStatus) this.handlers.onStatus(status, detail);
    }

    _emitMessage(msg) {
      if (this.handlers.onMessage) this.handlers.onMessage(msg);
    }

    _emitError(errMsg) {
      if (this.handlers.onError) this.handlers.onError(errMsg);
    }

    isConnected() {
      if (this.transport === 'socketio') {
        return Boolean(this.socket && this.socket.connected);
      }
      return Boolean(this.conn && this.conn.open);
    }

    createRoom(playerName, preferredCode = '', transportMode = 'auto') {
      this.disconnect();
      this.role = 'host';
      this.roomCode = (preferredCode || generateRoomCode()).toUpperCase().replace(/[^A-Z0-9]/g, '');

      const useSocketIO =
        transportMode === 'socketio' ||
        (transportMode === 'auto' && typeof root.io === 'function');

      if (useSocketIO) {
        this._initSocketIOHost(playerName);
      } else {
        this._initPeerJSHost(playerName);
      }
      return this.roomCode;
    }

    joinRoom(roomCode, playerName, transportMode = 'auto') {
      this.disconnect();
      this.role = 'guest';
      this.roomCode = roomCode.toUpperCase().replace(/[^A-Z0-9]/g, '');

      const useSocketIO =
        transportMode === 'socketio' ||
        (transportMode === 'auto' && typeof root.io === 'function');

      if (useSocketIO) {
        this._initSocketIOGuest(playerName);
      } else {
        this._initPeerJSGuest(playerName);
      }
    }

    // --- PeerJS (Zero-server WebRTC P2P across different locations) ---
    _createPeer(id = undefined) {
      if (typeof root.Peer !== 'function') {
        throw new Error(
          'PeerJS library failed to load. Check your internet connection or use Local / Bot mode.'
        );
      }
      return new root.Peer(id, {
        debug: 1,
        config: {
          iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' },
            { urls: 'stun:stun2.l.google.com:19302' },
            { urls: 'stun:stun.cloudflare.com:3478' },
          ],
        },
      });
    }

    _initPeerJSHost(playerName) {
      this.transport = 'peerjs';
      this._emitStatus('connecting', 'Creating online room...');
      try {
        this.peer = this._createPeer(PEER_PREFIX + this.roomCode);
      } catch (err) {
        this._emitError(err.message);
        return;
      }

      this.peer.on('open', () => {
        this._emitStatus('waiting', `Room ${this.roomCode} ready. Waiting for opponent...`);
      });

      this.peer.on('connection', (conn) => {
        // Accept incoming guest connection (or replace dropped connection)
        if (this.conn && this.conn.open) {
          this.conn.close();
        }
        this.conn = conn;
        this._wirePeerConn(conn, playerName);
      });

      this.peer.on('error', (err) => {
        if (err.type === 'unavailable-id') {
          this.roomCode = generateRoomCode();
          this._emitError('Room code collision — retrying with a new code...');
          this.createRoom(playerName, this.roomCode, 'peerjs');
          return;
        }
        this._emitError(`Connection error: ${err.message || err.type}`);
      });

      this.peer.on('disconnected', () => {
        // Keep WebRTC data channel alive if open, attempt signaling reconnect
        if (this.peer && !this.peer.destroyed) {
          try {
            this.peer.reconnect();
          } catch (_) {}
        }
      });
    }

    _initPeerJSGuest(playerName) {
      this.transport = 'peerjs';
      this._emitStatus('connecting', `Joining room ${this.roomCode}...`);
      try {
        this.peer = this._createPeer();
      } catch (err) {
        this._emitError(err.message);
        return;
      }

      const timeoutId = setTimeout(() => {
        if (!this.isConnected()) {
          this._emitError(
            `Could not connect to room "${this.roomCode}". Verify the code and ensure the host has the room open.`
          );
        }
      }, 16000);

      this.peer.on('open', () => {
        const conn = this.peer.connect(PEER_PREFIX + this.roomCode, {
          reliable: true,
          serialization: 'json',
        });
        this.conn = conn;
        this._wirePeerConn(conn, playerName, () => clearTimeout(timeoutId));
      });

      this.peer.on('error', (err) => {
        clearTimeout(timeoutId);
        if (err.type === 'peer-unavailable') {
          this._emitError(`Room "${this.roomCode}" was not found. Check the room code.`);
        } else {
          this._emitError(`Connection error: ${err.message || err.type}`);
        }
      });
    }

    _wirePeerConn(conn, playerName, onOpened) {
      conn.on('open', () => {
        if (onOpened) onOpened();
        this._emitStatus('connected', 'Opponent connected!');
        this._startHeartbeat();
        if (this.role === 'guest') {
          this.send({ type: 'HELLO', name: playerName });
        }
      });

      conn.on('data', (data) => {
        if (!data || typeof data !== 'object') return;
        if (data.type === 'PING') {
          this.send({ type: 'PONG', ts: data.ts });
          return;
        }
        if (data.type === 'PONG') {
          if (this.handlers.onLatency && data.ts) {
            this.handlers.onLatency(Math.max(1, Date.now() - data.ts));
          }
          return;
        }
        this._emitMessage(data);
      });

      conn.on('close', () => {
        this._stopHeartbeat();
        this._emitStatus('disconnected', 'Opponent disconnected.');
      });

      conn.on('error', (err) => {
        this._emitError(`Data channel error: ${err.message || err}`);
      });
    }

    // --- Optional Socket.IO Relay (when served by server/server.js) ---
    _initSocketIOHost(playerName) {
      this.transport = 'socketio';
      this._emitStatus('connecting', 'Connecting to relay server...');
      this.socket = root.io();
      this.socket.on('connect', () => {
        this.socket.emit('create_room', { roomCode: this.roomCode, name: playerName }, (res) => {
          if (res && res.ok) {
            this._emitStatus('waiting', `Room ${this.roomCode} ready. Waiting for opponent...`);
          } else {
            this._emitError((res && res.error) || 'Failed to create room on server');
          }
        });
      });
      this._wireSocketCommon(playerName);
    }

    _initSocketIOGuest(playerName) {
      this.transport = 'socketio';
      this._emitStatus('connecting', `Joining room ${this.roomCode}...`);
      this.socket = root.io();
      this.socket.on('connect', () => {
        this.socket.emit('join_room', { roomCode: this.roomCode, name: playerName }, (res) => {
          if (res && res.ok) {
            this._emitStatus('connected', 'Connected to room!');
            this.send({ type: 'HELLO', name: playerName });
          } else {
            this._emitError((res && res.error) || `Room "${this.roomCode}" not found`);
          }
        });
      });
      this._wireSocketCommon(playerName);
    }

    _wireSocketCommon() {
      this.socket.on('peer_joined', () => {
        this._emitStatus('connected', 'Opponent connected!');
        this._startHeartbeat();
      });
      this.socket.on('peer_left', () => {
        this._stopHeartbeat();
        this._emitStatus('disconnected', 'Opponent disconnected.');
      });
      this.socket.on('game_msg', (data) => {
        if (!data) return;
        if (data.type === 'PING') {
          this.send({ type: 'PONG', ts: data.ts });
          return;
        }
        if (data.type === 'PONG') {
          if (this.handlers.onLatency && data.ts) {
            this.handlers.onLatency(Math.max(1, Date.now() - data.ts));
          }
          return;
        }
        this._emitMessage(data);
      });
      this.socket.on('connect_error', () => {
        this._emitError('Relay server unreachable.');
      });
    }

    send(payload) {
      if (this.transport === 'socketio' && this.socket && this.socket.connected) {
        this.socket.emit('game_msg', { roomCode: this.roomCode, payload });
        return true;
      }
      if (this.conn && this.conn.open) {
        this.conn.send(payload);
        return true;
      }
      return false;
    }

    _startHeartbeat() {
      this._stopHeartbeat();
      this.pingTimer = setInterval(() => {
        this.send({ type: 'PING', ts: Date.now() });
      }, 3000);
    }

    _stopHeartbeat() {
      if (this.pingTimer) {
        clearInterval(this.pingTimer);
        this.pingTimer = null;
      }
    }

    disconnect() {
      this._stopHeartbeat();
      if (this.conn) {
        try {
          this.conn.close();
        } catch (_) {}
        this.conn = null;
      }
      if (this.peer) {
        try {
          this.peer.destroy();
        } catch (_) {}
        this.peer = null;
      }
      if (this.socket) {
        try {
          this.socket.disconnect();
        } catch (_) {}
        this.socket = null;
      }
      this.role = null;
      this.transport = null;
    }
  }

  root.LudoNetwork = OnlineNetwork;
  root.generateLudoRoomCode = generateRoomCode;
})(typeof window !== 'undefined' ? window : globalThis);
