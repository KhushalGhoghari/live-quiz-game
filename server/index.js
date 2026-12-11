const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const PORT = process.env.PORT || 3001;
const QUESTION_DURATION_MS = 10000;

const QUESTIONS = [
  {
    id: 1,
    text: 'Which protocol enables full-duplex, persistent communication over a single TCP connection?',
    options: ['HTTP/1.1 Polling', 'WebSocket', 'SMTP', 'FTP'],
    correctIndex: 1,
  },
  {
    id: 2,
    text: 'In Node.js, which component handles asynchronous non-blocking I/O callbacks?',
    options: ['Call Stack', 'Event Loop', 'CSSOM', 'Garbage Collector'],
    correctIndex: 1,
  },
  {
    id: 3,
    text: 'Why should quiz answer deadlines be validated using server timestamps rather than client timers?',
    options: [
      'Client timers are slower to render',
      'Client clocks can be skewed or manipulated',
      'JavaScript cannot run timers in browsers',
      'Servers do not support Date.now()',
    ],
    correctIndex: 1,
  },
  {
    id: 4,
    text: 'Which data structure provides O(1) average time complexity for room code lookups?',
    options: ['Linked List', 'Binary Search Tree', 'Hash Map', 'Stack'],
    correctIndex: 2,
  },
  {
    id: 5,
    text: 'What does a Redis Pub/Sub adapter enable for Socket.IO across multiple backend servers?',
    options: [
      'Automatic CSS minification',
      'Broadcasting room events across server instances',
      'Compressing images on the client',
      'Replacing TCP with UDP',
    ],
    correctIndex: 1,
  },
  {
    id: 6,
    text: 'Which HTTP status code indicates that a WebSocket protocol upgrade was accepted?',
    options: ['200 OK', '101 Switching Protocols', '204 No Content', '302 Found'],
    correctIndex: 1,
  },
];

const app = express();
app.use(cors());
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', activeRooms: rooms.size, serverTime: Date.now() });
});

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

/**
 * In-memory room store:
 * roomCode -> {
 *   roomCode,
 *   hostSocketId,
 *   status: 'waiting' | 'in_progress' | 'question_ended' | 'finished',
 *   currentQuestionIndex,
 *   questionStartedAt,
 *   endsAt,
 *   timerId,
 *   questions,
 *   players: Map<playerId, PlayerRecord>
 * }
 */
const rooms = new Map();

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  do {
    code = '';
    for (let i = 0; i < 6; i += 1) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
  } while (rooms.has(code));
  return code;
}

function getPlayersSnapshot(room) {
  return Array.from(room.players.values()).map((player) => ({
    playerId: player.playerId,
    name: player.name,
    score: player.score,
    connected: player.connected,
    hasAnsweredCurrent:
      room.currentQuestionIndex >= 0 &&
      player.answeredQuestions.has(room.currentQuestionIndex),
  }));
}

function getLeaderboard(room) {
  const sorted = Array.from(room.players.values()).sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.joinedAt - b.joinedAt;
  });

  return sorted.map((player, index) => ({
    rank: index + 1,
    playerId: player.playerId,
    name: player.name,
    score: player.score,
    connected: player.connected,
    hasAnsweredCurrent:
      room.currentQuestionIndex >= 0 &&
      player.answeredQuestions.has(room.currentQuestionIndex),
  }));
}

function getAnsweredCount(room) {
  if (room.currentQuestionIndex < 0) return 0;
  let count = 0;
  for (const player of room.players.values()) {
    if (player.answeredQuestions.has(room.currentQuestionIndex)) {
      count += 1;
    }
  }
  return count;
}

function buildPublicQuestion(room) {
  if (
    room.currentQuestionIndex < 0 ||
    room.currentQuestionIndex >= room.questions.length
  ) {
    return null;
  }
  const q = room.questions[room.currentQuestionIndex];
  return {
    questionIndex: room.currentQuestionIndex,
    totalQuestions: room.questions.length,
    question: {
      id: q.id,
      text: q.text,
      options: q.options,
    },
    endsAt: room.endsAt,
    durationMs: QUESTION_DURATION_MS,
    serverTime: Date.now(),
  };
}

function broadcastLeaderboard(room) {
  io.to(room.roomCode).emit('leaderboard', {
    leaderboard: getLeaderboard(room),
    answeredCount: getAnsweredCount(room),
    totalPlayers: room.players.size,
  });
}

function clearRoomTimer(room) {
  if (room.timerId) {
    clearTimeout(room.timerId);
    room.timerId = null;
  }
}

function endCurrentQuestion(roomCode) {
  const room = rooms.get(roomCode);
  if (!room || room.status !== 'in_progress') {
    return;
  }

  clearRoomTimer(room);
  room.status = 'question_ended';

  const q = room.questions[room.currentQuestionIndex];
  const leaderboard = getLeaderboard(room);

  io.to(roomCode).emit('question-ended', {
    questionIndex: room.currentQuestionIndex,
    totalQuestions: room.questions.length,
    correctIndex: q.correctIndex,
    correctOption: q.options[q.correctIndex],
    leaderboard,
    answeredCount: getAnsweredCount(room),
    totalPlayers: room.players.size,
  });

  broadcastLeaderboard(room);
}

io.on('connection', (socket) => {
  socket.on('create-quiz', () => {
    const roomCode = generateRoomCode();
    const room = {
      roomCode,
      hostSocketId: socket.id,
      status: 'waiting',
      currentQuestionIndex: -1,
      questionStartedAt: null,
      endsAt: null,
      timerId: null,
      questions: QUESTIONS,
      players: new Map(),
    };

    rooms.set(roomCode, room);
    socket.join(roomCode);
    socket.data = { role: 'host', roomCode };

    socket.emit('quiz-created', {
      roomCode,
      status: room.status,
      totalQuestions: room.questions.length,
      players: [],
      leaderboard: [],
    });
  });

  socket.on('join-quiz', (payload = {}) => {
    const roomCode = String(payload.roomCode || '').trim().toUpperCase();
    const rawName = String(payload.name || '').trim();
    const playerId = String(payload.playerId || '').trim();

    if (!roomCode) {
      socket.emit('error-message', { message: 'Room code is required.' });
      return;
    }

    const room = rooms.get(roomCode);
    if (!room) {
      socket.emit('error-message', {
        message: 'Quiz room not found. Check the room code and try again.',
      });
      return;
    }

    if (!playerId) {
      socket.emit('error-message', {
        message: 'Missing persistent player ID.',
      });
      return;
    }

    let player = room.players.get(playerId);
    let isReconnection = false;

    if (player) {
      isReconnection = true;
      player.socketId = socket.id;
      player.connected = true;
    } else {
      if (room.status === 'finished') {
        socket.emit('error-message', {
          message: 'This quiz has already ended.',
        });
        return;
      }

      if (!rawName || rawName.length > 30) {
        socket.emit('error-message', {
          message: 'Please enter a valid name (1 to 30 characters).',
        });
        return;
      }

      player = {
        playerId,
        name: rawName,
        score: 0,
        socketId: socket.id,
        connected: true,
        joinedAt: Date.now(),
        answeredQuestions: new Map(),
      };
      room.players.set(playerId, player);
    }

    socket.join(roomCode);
    socket.data = { role: 'player', roomCode, playerId };

    const activeQuestion =
      room.currentQuestionIndex >= 0 && room.status !== 'finished'
        ? buildPublicQuestion(room)
        : null;

    const existingAnswer =
      room.currentQuestionIndex >= 0
        ? player.answeredQuestions.get(room.currentQuestionIndex) || null
        : null;

    const currentQ =
      room.currentQuestionIndex >= 0
        ? room.questions[room.currentQuestionIndex]
        : null;

    socket.emit('joined-success', {
      roomCode,
      playerId: player.playerId,
      name: player.name,
      score: player.score,
      isReconnection,
      status: room.status,
      totalQuestions: room.questions.length,
      currentQuestionIndex: room.currentQuestionIndex,
      currentQuestion: activeQuestion,
      hasAnswered: Boolean(existingAnswer),
      previousAnswer: existingAnswer
        ? {
            selectedIndex: existingAnswer.selectedIndex,
            isCorrect: existingAnswer.isCorrect,
            pointsEarned: existingAnswer.pointsEarned,
          }
        : null,
      // Only reveal correctIndex if the current question has already ended
      correctIndex:
        room.status === 'question_ended' && currentQ
          ? currentQ.correctIndex
          : null,
      leaderboard: getLeaderboard(room),
    });

    io.to(roomCode).emit('player-joined', {
      player: {
        playerId: player.playerId,
        name: player.name,
        score: player.score,
        connected: player.connected,
      },
      isReconnection,
      players: getPlayersSnapshot(room),
    });

    broadcastLeaderboard(room);
  });

  socket.on('next-question', (payload = {}) => {
    const roomCode = String(payload.roomCode || '').trim().toUpperCase();
    const room = rooms.get(roomCode);

    if (!room) {
      socket.emit('error-message', { message: 'Quiz room not found.' });
      return;
    }

    if (
      socket.data?.role !== 'host' ||
      socket.data?.roomCode !== roomCode ||
      room.hostSocketId !== socket.id
    ) {
      socket.emit('error-message', {
        message: 'Unauthorized: only the room host can advance questions.',
      });
      return;
    }

    if (room.status === 'finished') {
      socket.emit('error-message', { message: 'Quiz is already finished.' });
      return;
    }

    if (room.status === 'in_progress') {
      socket.emit('error-message', {
        message: 'Wait for the current 10-second question to end first.',
      });
      return;
    }

    clearRoomTimer(room);
    room.currentQuestionIndex += 1;

    if (room.currentQuestionIndex >= room.questions.length) {
      room.status = 'finished';
      room.questionStartedAt = null;
      room.endsAt = null;

      const finalLeaderboard = getLeaderboard(room);
      io.to(roomCode).emit('quiz-finished', {
        roomCode,
        totalQuestions: room.questions.length,
        leaderboard: finalLeaderboard,
      });
      broadcastLeaderboard(room);
      return;
    }

    const now = Date.now();
    const endsAt = now + QUESTION_DURATION_MS;

    room.status = 'in_progress';
    room.questionStartedAt = now;
    room.endsAt = endsAt;

    room.timerId = setTimeout(() => {
      endCurrentQuestion(roomCode);
    }, QUESTION_DURATION_MS);

    io.to(roomCode).emit('new-question', buildPublicQuestion(room));
    broadcastLeaderboard(room);
  });

  socket.on('submit-answer', (payload = {}) => {
    const now = Date.now();
    const roomCode = String(payload.roomCode || '').trim().toUpperCase();
    const { questionIndex, optionIndex } = payload;

    const room = rooms.get(roomCode);
    if (!room) {
      socket.emit('error-message', { message: 'Quiz room not found.' });
      return;
    }

    if (
      socket.data?.role !== 'player' ||
      socket.data?.roomCode !== roomCode ||
      !socket.data?.playerId
    ) {
      socket.emit('error-message', {
        message: 'You must join this quiz room before submitting answers.',
      });
      return;
    }

    const player = room.players.get(socket.data.playerId);
    if (!player) {
      socket.emit('error-message', {
        message: 'Player record not found in this room.',
      });
      return;
    }

    if (room.status !== 'in_progress') {
      const msg = 'No active question is accepting answers right now.';
      socket.emit('answer-result', { accepted: false, reason: msg });
      socket.emit('error-message', { message: msg });
      return;
    }

    if (questionIndex !== room.currentQuestionIndex) {
      const msg = 'Submitted answer does not match the active question.';
      socket.emit('answer-result', { accepted: false, reason: msg });
      socket.emit('error-message', { message: msg });
      return;
    }

    const currentQ = room.questions[room.currentQuestionIndex];
    if (
      !Number.isInteger(optionIndex) ||
      optionIndex < 0 ||
      optionIndex >= currentQ.options.length
    ) {
      const msg = 'Invalid answer option selected.';
      socket.emit('answer-result', { accepted: false, reason: msg });
      socket.emit('error-message', { message: msg });
      return;
    }

    if (player.answeredQuestions.has(room.currentQuestionIndex)) {
      const msg = 'Duplicate submission rejected: you already answered.';
      socket.emit('answer-result', { accepted: false, reason: msg });
      socket.emit('error-message', { message: msg });
      return;
    }

    if (!room.endsAt || now > room.endsAt) {
      const msg = 'Time expired! Late answers are not accepted.';
      socket.emit('answer-result', { accepted: false, reason: msg });
      socket.emit('error-message', { message: msg });
      return;
    }

    const isCorrect = optionIndex === currentQ.correctIndex;
    let pointsEarned = 0;

    if (isCorrect) {
      const remainingMs = Math.max(0, room.endsAt - now);
      const speedRatio = Math.min(1, remainingMs / QUESTION_DURATION_MS);
      const speedBonus = Math.round(500 * speedRatio);
      pointsEarned = 500 + speedBonus;
    }

    player.score += pointsEarned;
    player.answeredQuestions.set(room.currentQuestionIndex, {
      selectedIndex: optionIndex,
      isCorrect,
      pointsEarned,
      responseTimeMs: now - room.questionStartedAt,
    });

    socket.emit('answer-result', {
      accepted: true,
      questionIndex: room.currentQuestionIndex,
      selectedIndex: optionIndex,
      isCorrect,
      pointsEarned,
      totalScore: player.score,
    });

    io.to(roomCode).emit('player-joined', {
      players: getPlayersSnapshot(room),
    });
    broadcastLeaderboard(room);
  });

  socket.on('disconnect', () => {
    const { role, roomCode, playerId } = socket.data || {};
    if (!roomCode) return;

    const room = rooms.get(roomCode);
    if (!room) return;

    if (role === 'player' && playerId) {
      const player = room.players.get(playerId);
      if (player && player.socketId === socket.id) {
        player.connected = false;
        player.socketId = null;

        io.to(roomCode).emit('player-joined', {
          players: getPlayersSnapshot(room),
        });
        broadcastLeaderboard(room);
      }
    }
  });
});

server.listen(PORT, () => {
  console.log(`Live Quiz Server listening on http://localhost:${PORT}`);
});
