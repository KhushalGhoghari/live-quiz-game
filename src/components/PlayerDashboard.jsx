import { useCallback, useEffect, useRef, useState } from 'react';
import {
  LogIn,
  LogOut,
  Award,
  Wifi,
  WifiOff,
  AlertCircle,
  RefreshCw,
  Flag,
} from 'lucide-react';
import { socket } from '../socket';
import Leaderboard from './Leaderboard';
import QuestionCard from './QuestionCard';

const PLAYER_ID_KEY = 'live_quiz_player_id';
const SESSION_KEY = 'live_quiz_session';

function getOrCreatePlayerId() {
  let id = localStorage.getItem(PLAYER_ID_KEY);
  if (!id) {
    id =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `player_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(PLAYER_ID_KEY, id);
  }
  return id;
}

export default function PlayerDashboard() {
  const [playerId] = useState(() => getOrCreatePlayerId());
  const [name, setName] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
      return saved?.name || '';
    } catch {
      return '';
    }
  });
  const [roomCodeInput, setRoomCodeInput] = useState(() => {
    const urlRoom = new URLSearchParams(window.location.search).get('room');
    if (urlRoom) return urlRoom.trim().toUpperCase().slice(0, 6);
    try {
      const saved = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
      return saved?.roomCode || '';
    } catch {
      return '';
    }
  });

  const [joined, setJoined] = useState(false);
  const [roomCode, setRoomCode] = useState('');
  const [playerName, setPlayerName] = useState('');
  const [score, setScore] = useState(0);
  const [status, setStatus] = useState('waiting');
  const [totalQuestions, setTotalQuestions] = useState(0);
  const [currentQuestion, setCurrentQuestion] = useState(null);
  const [endsAt, setEndsAt] = useState(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [hasAnswered, setHasAnswered] = useState(false);
  const [selectedOption, setSelectedOption] = useState(null);
  const [answerResult, setAnswerResult] = useState(null);
  const [correctIndex, setCorrectIndex] = useState(null);
  const [leaderboard, setLeaderboard] = useState([]);
  const [isConnected, setIsConnected] = useState(socket.connected);
  const [reconnectedBanner, setReconnectedBanner] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const activeSessionRef = useRef({ joined: false, roomCode: '', name: '' });

  const emitJoin = useCallback(
    (code, displayName) => {
      const cleanCode = String(code || '').trim().toUpperCase();
      const cleanName = String(displayName || '').trim();
      if (!cleanCode) return;
      socket.emit('join-quiz', {
        roomCode: cleanCode,
        name: cleanName,
        playerId,
      });
    },
    [playerId]
  );

  // Attempt automatic session restore if user refreshed while in an active room
  useEffect(() => {
    const urlRoom = new URLSearchParams(window.location.search)
      .get('room')
      ?.trim()
      .toUpperCase();
    try {
      const saved = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
      if (
        saved?.roomCode &&
        saved?.name &&
        socket.connected &&
        (!urlRoom || urlRoom === saved.roomCode)
      ) {
        emitJoin(saved.roomCode, saved.name);
      }
    } catch {
      // ignore malformed storage
    }
  }, [emitJoin]);

  useEffect(() => {
    const onConnect = () => {
      setIsConnected(true);
      if (activeSessionRef.current.joined) {
        emitJoin(activeSessionRef.current.roomCode, activeSessionRef.current.name);
      } else {
        const urlRoom = new URLSearchParams(window.location.search)
          .get('room')
          ?.trim()
          .toUpperCase();
        try {
          const saved = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
          if (
            saved?.roomCode &&
            saved?.name &&
            (!urlRoom || urlRoom === saved.roomCode)
          ) {
            emitJoin(saved.roomCode, saved.name);
          }
        } catch {
          // ignore
        }
      }
    };

    const onDisconnect = () => {
      setIsConnected(false);
    };

    const onJoinedSuccess = (data) => {
      setJoined(true);
      setRoomCode(data.roomCode);
      setPlayerName(data.name);
      setScore(data.score ?? 0);
      setStatus(data.status || 'waiting');
      setTotalQuestions(data.totalQuestions || 0);
      setCurrentQuestion(data.currentQuestion || null);
      setEndsAt(data.currentQuestion?.endsAt || null);
      if (typeof data.currentQuestion?.serverTime === 'number') {
        setClockOffsetMs(data.currentQuestion.serverTime - Date.now());
      }
      setHasAnswered(Boolean(data.hasAnswered));
      setSelectedOption(
        data.previousAnswer ? data.previousAnswer.selectedIndex : null
      );
      setAnswerResult(
        data.previousAnswer
          ? {
              accepted: true,
              isCorrect: data.previousAnswer.isCorrect,
              pointsEarned: data.previousAnswer.pointsEarned,
            }
          : null
      );
      setCorrectIndex(
        typeof data.correctIndex === 'number' ? data.correctIndex : null
      );
      setLeaderboard(data.leaderboard || []);
      setErrorMsg('');

      activeSessionRef.current = {
        joined: true,
        roomCode: data.roomCode,
        name: data.name,
      };
      localStorage.setItem(
        SESSION_KEY,
        JSON.stringify({ roomCode: data.roomCode, name: data.name })
      );

      if (data.isReconnection) {
        setReconnectedBanner(true);
        setTimeout(() => setReconnectedBanner(false), 4000);
      }
    };

    const onNewQuestion = (data) => {
      setStatus('in_progress');
      setCurrentQuestion(data);
      setTotalQuestions(data.totalQuestions || 0);
      setEndsAt(data.endsAt);
      if (typeof data.serverTime === 'number') {
        setClockOffsetMs(data.serverTime - Date.now());
      }
      setHasAnswered(false);
      setSelectedOption(null);
      setAnswerResult(null);
      setCorrectIndex(null);
      setErrorMsg('');
    };

    const onAnswerResult = (data) => {
      setAnswerResult(data);
      if (data.accepted) {
        setHasAnswered(true);
        setSelectedOption(data.selectedIndex);
        if (typeof data.totalScore === 'number') {
          setScore(data.totalScore);
        }
      }
    };

    const onQuestionEnded = (data) => {
      setStatus('question_ended');
      setCorrectIndex(data.correctIndex);
      if (Array.isArray(data.leaderboard)) {
        setLeaderboard(data.leaderboard);
      }
    };

    const onLeaderboard = (data) => {
      if (Array.isArray(data.leaderboard)) {
        setLeaderboard(data.leaderboard);
        const me = data.leaderboard.find((p) => p.playerId === playerId);
        if (me) {
          setScore(me.score);
        }
      }
    };

    const onQuizFinished = (data) => {
      setStatus('finished');
      setEndsAt(null);
      if (Array.isArray(data.leaderboard)) {
        setLeaderboard(data.leaderboard);
        const me = data.leaderboard.find((p) => p.playerId === playerId);
        if (me) {
          setScore(me.score);
        }
      }
    };

    const onErrorMessage = (data) => {
      if (!data?.message) return;
      setErrorMsg(data.message);
      // If saved session room no longer exists (e.g. server restarted), clear stale session
      if (
        data.message.includes('not found') ||
        data.message.includes('already ended')
      ) {
        localStorage.removeItem(SESSION_KEY);
        activeSessionRef.current = { joined: false, roomCode: '', name: '' };
        setJoined(false);
      }
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('joined-success', onJoinedSuccess);
    socket.on('new-question', onNewQuestion);
    socket.on('answer-result', onAnswerResult);
    socket.on('question-ended', onQuestionEnded);
    socket.on('leaderboard', onLeaderboard);
    socket.on('quiz-finished', onQuizFinished);
    socket.on('error-message', onErrorMessage);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('joined-success', onJoinedSuccess);
      socket.off('new-question', onNewQuestion);
      socket.off('answer-result', onAnswerResult);
      socket.off('question-ended', onQuestionEnded);
      socket.off('leaderboard', onLeaderboard);
      socket.off('quiz-finished', onQuizFinished);
      socket.off('error-message', onErrorMessage);
    };
  }, [emitJoin, playerId]);

  const handleJoinSubmit = (e) => {
    e.preventDefault();
    setErrorMsg('');
    const cleanCode = roomCodeInput.trim().toUpperCase();
    const cleanName = name.trim();
    if (!cleanName) {
      setErrorMsg('Please enter your name.');
      return;
    }
    if (!cleanCode) {
      setErrorMsg('Please enter the 6-character room code.');
      return;
    }
    emitJoin(cleanCode, cleanName);
  };

  const handleSelectOption = (optionIndex) => {
    if (!currentQuestion || hasAnswered || status !== 'in_progress') return;
    setErrorMsg('');
    setSelectedOption(optionIndex);
    setHasAnswered(true);
    socket.emit('submit-answer', {
      roomCode,
      questionIndex: currentQuestion.questionIndex,
      optionIndex,
    });
  };

  const handleLeaveRoom = () => {
    localStorage.removeItem(SESSION_KEY);
    activeSessionRef.current = { joined: false, roomCode: '', name: '' };
    setJoined(false);
    setRoomCode('');
    setCurrentQuestion(null);
    setLeaderboard([]);
    setScore(0);
    setErrorMsg('');
  };

  const myRank = leaderboard.find((p) => p.playerId === playerId)?.rank;

  if (!joined) {
    return (
      <div className="center-stage">
        <form className="join-card" onSubmit={handleJoinSubmit}>
          <span className="eyebrow">Player Entry</span>
          <h1>Join a Live Quiz</h1>
          <p className="hero-subtitle">
            Enter your display name and the 6-character room code shared by the
            host.
          </p>

          {errorMsg && (
            <div className="alert-error">
              <AlertCircle size={16} />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="form-group">
            <label htmlFor="player-name">Your Name</label>
            <input
              id="player-name"
              type="text"
              maxLength={30}
              placeholder="e.g. Alex"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label htmlFor="room-code">Room Code</label>
            <input
              id="room-code"
              type="text"
              maxLength={6}
              placeholder="e.g. AB12CD"
              className="input-code"
              value={roomCodeInput}
              onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
            />
          </div>

          <button type="submit" className="btn-primary btn-lg btn-full">
            <LogIn size={18} />
            Join Quiz
          </button>

          <p className="player-id-hint">
            Persistent Player ID: <code>{playerId.slice(0, 12)}...</code>
          </p>
        </form>
      </div>
    );
  }

  return (
    <div className="dashboard-grid">
      <div className="dashboard-main">
        <div className="player-status-bar">
          <div className="player-identity">
            <span className="badge badge-purple">Room {roomCode}</span>
            <span className="player-display-name">{playerName}</span>
            <span
              className={`conn-pill ${isConnected ? 'conn-online' : 'conn-offline'}`}
            >
              {isConnected ? <Wifi size={14} /> : <WifiOff size={14} />}
              {isConnected ? 'Connected' : 'Reconnecting...'}
            </span>
          </div>

          <div className="player-score-actions">
            <div className="score-pill">
              <Award size={16} />
              <span>{score.toLocaleString()} pts</span>
              {myRank ? <span className="rank-sub">#{myRank}</span> : null}
            </div>
            <button
              type="button"
              className="btn-ghost"
              onClick={handleLeaveRoom}
              title="Leave room"
            >
              <LogOut size={15} />
              Leave
            </button>
          </div>
        </div>

        {reconnectedBanner && (
          <div className="alert-info">
            <RefreshCw size={16} />
            <span>
              Reconnected! Your score ({score} pts) and quiz progress were
              restored.
            </span>
          </div>
        )}

        {errorMsg && (
          <div className="alert-error">
            <AlertCircle size={16} />
            <span>{errorMsg}</span>
          </div>
        )}

        {status === 'waiting' && (
          <div className="panel-card waiting-panel">
            <h3>You are in!</h3>
            <p>
              Waiting for the host to start the quiz. Get ready — each question
              has a strict 10-second timer.
            </p>
          </div>
        )}

        {status === 'finished' && (
          <div className="panel-card finished-panel">
            <Flag size={28} className="accent-icon" />
            <h2>Quiz Finished!</h2>
            <p>
              You finished {myRank ? `in #${myRank} place ` : ''}with{' '}
              <strong>{score.toLocaleString()} points</strong> across{' '}
              {totalQuestions} questions.
            </p>
          </div>
        )}

        {(status === 'in_progress' || status === 'question_ended') &&
          currentQuestion && (
            <>
              <QuestionCard
                key={currentQuestion.questionIndex}
                questionData={currentQuestion}
                endsAt={endsAt}
                isActive={status === 'in_progress'}
                questionEnded={status === 'question_ended'}
                correctIndex={correctIndex}
                hasAnswered={hasAnswered}
                selectedOption={selectedOption}
                answerResult={answerResult}
                clockOffsetMs={clockOffsetMs}
                onSelectOption={handleSelectOption}
              />

              {status === 'question_ended' && (
                <div className="panel-card next-wait-banner">
                  Question ended. Waiting for the host to launch the next
                  question...
                </div>
              )}
            </>
          )}
      </div>

      <aside className="dashboard-sidebar">
        <Leaderboard leaderboard={leaderboard} currentPlayerId={playerId} />
      </aside>
    </div>
  );
}
