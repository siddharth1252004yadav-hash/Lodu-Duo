const path = require('path');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;

// Serve static frontend files from project root
app.use(express.static(path.join(__dirname, '..')));

// Track active 1v1 rooms: roomCode -> { hostSocketId, guestSocketId }
const rooms = new Map();

io.on('connection', (socket) => {
  socket.on('create_room', ({ roomCode }, ack) => {
    const code = String(roomCode || '').toUpperCase().trim();
    if (!code) {
      return ack && ack({ ok: false, error: 'Invalid room code' });
    }
    if (rooms.has(code)) {
      return ack && ack({ ok: false, error: 'Room code already exists' });
    }
    rooms.set(code, { hostId: socket.id, guestId: null });
    socket.join(code);
    socket.data.roomCode = code;
    socket.data.role = 'host';
    if (ack) ack({ ok: true, roomCode: code });
  });

  socket.on('join_room', ({ roomCode }, ack) => {
    const code = String(roomCode || '').toUpperCase().trim();
    const room = rooms.get(code);
    if (!room) {
      return ack && ack({ ok: false, error: `Room "${code}" not found` });
    }
    if (room.guestId && room.guestId !== socket.id) {
      return ack && ack({ ok: false, error: 'Room is already full (1v1)' });
    }
    room.guestId = socket.id;
    socket.join(code);
    socket.data.roomCode = code;
    socket.data.role = 'guest';
    if (ack) ack({ ok: true, roomCode: code });
    socket.to(code).emit('peer_joined');
  });

  socket.on('game_msg', ({ roomCode, payload }) => {
    const code = String(roomCode || socket.data.roomCode || '').toUpperCase();
    if (!code) return;
    socket.to(code).emit('game_msg', payload);
  });

  socket.on('disconnect', () => {
    const code = socket.data.roomCode;
    if (!code || !rooms.has(code)) return;
    const room = rooms.get(code);
    if (socket.id === room.hostId) {
      socket.to(code).emit('peer_left');
      rooms.delete(code);
    } else if (socket.id === room.guestId) {
      room.guestId = null;
      socket.to(code).emit('peer_left');
    }
  });
});

server.listen(PORT, () => {
  console.log(`Ludo Duo server running on http://localhost:${PORT}`);
});
