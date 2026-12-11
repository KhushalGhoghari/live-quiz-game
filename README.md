# PulseQuiz — Live Multiplayer Quiz Game

A real-time multiplayer quiz application built with React, Vite, Node.js, Express, and Socket.IO. A host creates a quiz room and broadcasts 10-second multiple-choice questions one by one, while players join via a 6-character room code, submit answers against a server-authoritative deadline, earn speed-weighted points, and track live rankings on a real-time leaderboard.

---

## 1. Features

- **Host Control Dashboard**
  - One-click quiz room creation with a unique 6-character room code.
  - Real-time connected player roster with online/offline and submission status indicators.
  - Step-by-step question pacing (`Start Quiz` / `Next Question` / `Finish Quiz`) locked during active 10-second rounds.
  - Live question preview, answer progress counter, and live leaderboard.
- **Player Dashboard**
  - Join via display name and 6-character room code.
  - Synchronized 10-second countdown calculated from the server-issued `endsAt` timestamp.
  - Single-submission enforcement (buttons lock immediately upon submission or expiry).
  - Immediate per-question feedback (`+points` earned) without exposing the correct answer before the question ends.
  - Live leaderboard highlighting the player's current rank and score.
- **Server-Authoritative Timing & Validation**
  - All 10-second timers and `endsAt` deadlines are generated and enforced on the backend via `Date.now()`.
  - Rejects unauthenticated room submissions, invalid option indexes, duplicate submissions, and late answers.
- **Seamless Reconnection**
  - Persistent `playerId` stored in browser `localStorage`.
  - Disconnected players retain their server-side score and submission history and automatically restore active question state, deadline, and answer lock upon reconnecting—without creating duplicate entries.

---

## 2. Technology Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, Vite, JavaScript, CSS, `lucide-react` |
| Real-Time Transport | Socket.IO (`socket.io` & `socket.io-client`) |
| Backend | Node.js, Express 5 |
| State Store (Prototype) | In-memory JavaScript `Map` structures |

---

## 3. Project Structure

```text
live-quiz-game/
├── server/
│   ├── index.js            # Express + Socket.IO server, room state, timers, scoring
│   └── package.json        # Backend dependencies and start script
├── src/
│   ├── components/
│   │   ├── HostDashboard.jsx
│   │   ├── PlayerDashboard.jsx
│   │   ├── Leaderboard.jsx
│   │   ├── QuestionCard.jsx
│   │   └── Timer.jsx
│   ├── App.jsx             # Role switcher (Host / Player) and connection status
│   ├── App.css             # Dark navy & purple SaaS theme + light question card
│   ├── index.css
│   ├── main.jsx
│   └── socket.js           # Shared Socket.IO client instance
├── index.html
├── package.json            # Frontend dependencies and Vite scripts
├── vite.config.js
└── README.md
```

---

## 4. Installation & Running Locally

### Prerequisites
- Node.js (v18+ recommended) and npm.

### Install Dependencies

From the project root (`d:\Project_Tech_Ahir`):

```bash
# Install frontend dependencies
npm install

# Install backend dependencies
cd server
npm install
cd ..
```

### Run the Application

Open two terminals:

**Terminal 1 — Start the Backend (port `3001`):**
```bash
cd server
npm start
```

**Terminal 2 — Start the Frontend (port `5173`):**
```bash
npm run dev
```

Open `http://localhost:5173` in one browser window and switch to **Host** (or visit `http://localhost:5173/?role=host`) to create a quiz. Open a second browser or incognito window at `http://localhost:5173` as **Player** to join with the generated room code.

---

## 5. Architecture & Socket.IO Event Flow

### Architecture Overview
The Express HTTP server hosts a `/health` endpoint and attaches a Socket.IO server managing room-scoped state inside an in-memory `rooms` `Map`. Every room isolates its own `players` `Map`, active `timerId`, `currentQuestionIndex`, and `endsAt` timestamp. Authorization checks verify `socket.data.role`, `socket.data.roomCode`, and `room.hostSocketId` so only the creator of a room can advance questions, and only joined players can submit answers to their room.

### Event Flow
1. **Room Creation**: Host emits `create-quiz` -> Server generates a unique 6-character code, stores the room, and emits `quiz-created`.
2. **Joining / Reconnecting**: Player emits `join-quiz` (`{ roomCode, name, playerId }`) -> Server validates room/player, joins the Socket.IO room, emits `joined-success` (including restored state if reconnecting), and broadcasts `player-joined` and `leaderboard`.
3. **Question Broadcast**: Host emits `next-question` (`{ roomCode }`) -> Server sets `endsAt = Date.now() + 10000`, schedules a single `setTimeout` for 10 seconds, and broadcasts `new-question` (omitting `correctIndex`) to all clients in the room.
4. **Answer Submission**: Player emits `submit-answer` (`{ roomCode, questionIndex, optionIndex }`) -> Server validates room membership, active question index, valid option index, no prior submission, and `Date.now() <= room.endsAt`, computes the score, emits `answer-result` to the player, and broadcasts updated `leaderboard`.
5. **Question Completion**: When the 10-second server timer fires, `endCurrentQuestion` sets status to `question_ended`, clears the timer, and broadcasts `question-ended` (revealing `correctIndex`) and `leaderboard`.
6. **Quiz Completion**: Advancing past the final question sets status to `finished`, clears timers, and broadcasts `quiz-finished` with the final rankings.

---

## 6. Scoring Algorithm

Scoring is computed strictly on the backend:

- **Incorrect answer**: `0` points.
- **Correct answer**: `500` base points + up to `500` speed bonus points:

```js
const remainingMs = Math.max(0, room.endsAt - now);
const speedRatio = Math.min(1, remainingMs / 10000);
const speedBonus = Math.round(500 * speedRatio);
const pointsEarned = 500 + speedBonus;
```

- Answering correctly in ~0s earns `1000` points; answering in ~2s earns ~`900` points; answering in ~9s earns ~`550` points.

---

## 7. Reconnection Mechanism

- On load, `PlayerDashboard` reads or generates a persistent `playerId` in `localStorage` (`live_quiz_player_id`) and caches the active `{ roomCode, name }` session (`live_quiz_session`).
- If a player drops connection or refreshes the page, Socket.IO reconnects and re-emits `join-quiz` with the same `playerId`.
- The server detects the existing `playerId` in `room.players`, updates `socketId` and `connected = true` without creating a duplicate entry, and returns `joined-success` with their accumulated `score`, `currentQuestion`, `endsAt`, `hasAnswered`, and `previousAnswer`.
- If the player already submitted an answer for the active question, the UI immediately locks the buttons and the server rejects any replay attempt.

---

## 8. Limitations of the Current Prototype

- **Single-process in-memory state**: All rooms, players, and timers reside in Node.js process memory; restarting the server clears active games, and horizontal scaling across multiple processes is not supported without an external store.
- **Per-answer leaderboard broadcast**: Broadcasting the full sorted leaderboard on every answer works well for small rooms, but causes O(N²) network fan-out at massive scale.
- **Static question bank**: Uses 6 predefined in-memory questions rather than a host-editable database.
- **Prototype capacity**: This implementation is built for single-instance local/demo usage and has **not** been load-tested for 100,000 concurrent players.

---

## 9. System Design Note: Scaling to 100,000 Simultaneous Players

To support 100,000 concurrent players answering within the same 10-second window on patchy mobile networks, the prototype would evolve into a distributed, horizontally scaled architecture:

- **Horizontal Backend Scaling & WebSocket Load Balancing**: Run a fleet of stateless Node.js/Socket.IO (or uWebSockets) gateway pods behind Layer-4/Layer-7 load balancers (e.g., AWS NLB / Envoy) configured for WebSocket upgrades. Prefer WebSocket-first transport (`transports: ['websocket']`) or sticky sessions during HTTP long-polling handshakes, and enforce jittered exponential backoff on client reconnects to prevent a thundering herd when mobile networks flap.
- **Redis Pub/Sub Adapter for Cross-Instance Fan-Out**: Attach `@socket.io/redis-adapter` (or Redis Sharded Pub/Sub) so a `new-question` event published by the host's gateway node reaches all 100,000 players distributed across dozens of WebSocket nodes. For 100k users in one room, pre-serialize the `new-question` payload once per node rather than re-encoding JSON per socket.
- **Shared Live State & Atomic Validation in Redis**: Move room metadata, active question state, and player records out of Node.js memory into a Redis Cluster. Validate submissions with an atomic Redis Lua script that checks `room.status === 'in_progress'`, `serverNow <= endsAt`, and sets a per-player-per-question idempotency key (`SET ... NX`) in a single round trip—eliminating race conditions and duplicate scoring across instances.
- **Throttled Leaderboard Aggregation via Redis Sorted Sets**: Store scores in a Redis Sorted Set (`ZINCRBY` on correct answers) rather than sorting 100k players in Node.js. Instead of broadcasting full leaderboards on every submission (which would trigger 10 billion message deliveries over 10 seconds), push only the **top 10–50** entries on a throttled tick (e.g., every 1 second and once on `question-ended`) while fetching individual player rank lazily via `ZREVRANK`.
- **Server-Authoritative Timing Across Nodes**: Synchronize all backend nodes with NTP/chrony, store the canonical `endsAt` timestamp in Redis, and evaluate deadlines using the authoritative backend clock (or Redis `TIME`) when the answer arrives—never trusting client clocks.
- **Asynchronous Database Persistence**: Decouple the real-time 10-second hot path from disk I/O. Emit validated answer events to a durable stream (Kafka or Redis Streams) so background worker services batch-write player scores, answer audit logs, and final quiz history into PostgreSQL without adding latency to live answer processing.
