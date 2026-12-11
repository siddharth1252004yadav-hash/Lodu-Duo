# Ludo Duo — 2-Dice Online 1v1 Ludo

An online 1v1 Ludo game built with custom 2-dice rules so two players can play together from different locations.

## Custom Game Rules
1. **1v1 Opposite Corners**: Players start on opposite corners (`Red vs Yellow` or `Green vs Blue`) — 26 squares apart.
2. **Played with 2 Dice**: Every turn rolls `Die 1` and `Die 2`.
3. **Unlock on Total Sum 7**: Rolling a combined total of `7` (`1+6`, `2+5`, `3+4`, etc.) allows unlocking a new piece from base onto your colored start square (consumes both dice for that turn). If you already have pieces on the board, you can choose to move them instead of unlocking.
4. **Bonus Turn on Total Sum 10**: Whenever `Die 1 + Die 2 = 10` (`4+6`, `5+5`, `6+4`), you get **another roll** after completing your moves!
5. **Move Either Die in Any Order**: Use `Die 1` or `Die 2` in any order on any unlocked piece(s), or move one piece by both dice.
6. **Strict Safe Houses**: There are **no mid-track star safe houses**. Only the colored start square near each color's home base is safe (`★`). Landing on an opponent anywhere else on the outer track captures them back to base!

---

## How to Play Online 1v1 (Different Locations)

### Option A: Zero-Server Instant Play (Built-in PeerJS WebRTC)
No Node.js or backend server required!
1. Host this folder on any free static host (e.g. **Netlify Drop**, **GitHub Pages**, **Vercel**, or **Cloudflare Pages**) — OR simply open `index.html` in Chrome/Edge on both computers.
2. **Player 1** clicks **Create Online Room** and shares the 6-character Room Code (or the Invite Link if hosted online).
3. **Player 2** (in any location) opens the game, enters the Room Code, and clicks **Join Room**.

### Option B: Optional Node.js + Socket.IO Relay Server
If a player is behind a strict firewall that blocks P2P WebRTC, you can run or deploy the included relay server (`server/server.js`) on Render, Railway, or locally:
```bash
cd server
npm install
npm start
```
The frontend automatically detects `/socket.io/socket.io.js` when served by `server.js` and routes multiplayer through Socket.IO.
