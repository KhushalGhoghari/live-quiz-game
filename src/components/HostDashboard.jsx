import { useEffect, useState } from 'react';
import {
  Copy,
  Check,
  Play,
  SkipForward,
  Users,
  Radio,
  Flag,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';
import { socket } from '../socket';
import Leaderboard from './Leaderboard';
import QuestionCard from './QuestionCard';

export default function HostDashboard() {
  const [roomCode, setRoomCode] = useState('');
  const [status, setStatus] = useState('idle'); // idle | waiting | in_progress | question_ended | finished
  const [totalQuestions, setTotalQuestions] = useState(0);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(-1);
  const [currentQuestion, setCurrentQuestion] = useState(null);
  const [endsAt, setEndsAt] = useState(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [correctIndex, setCorrectIndex] = useState(null);
  const [players, setPlayers] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [answeredCount, setAnsweredCount] = useState(0);
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    const onQuizCreated = (data) => {
      setRoomCode(data.roomCode);
      setStatus(data.status || 'waiting');
      setTotalQuestions(data.totalQuestions || 0);
      setCurrentQuestionIndex(-1);
      setCurrentQuestion(null);
      setEndsAt(null);
      setCorrectIndex(null);
      setPlayers(data.players || []);
      setLeaderboard(data.leaderboard || []);
      setAnsweredCount(0);
      setErrorMsg('');
    };

    const onPlayerJoined = (data) => {
      if (Array.isArray(data.players)) {
        setPlayers(data.players);
      }
    };

    const onNewQuestion = (data) => {
      setStatus('in_progress');
      setCurrentQuestionIndex(data.questionIndex);
      setTotalQuestions(data.totalQuestions);
      setCurrentQuestion(data);
      setEndsAt(data.endsAt);
      if (typeof data.serverTime === 'number') {
        setClockOffsetMs(data.serverTime - Date.now());
      }
      setCorrectIndex(null);
      setAnsweredCount(0);
      setErrorMsg('');
    };

    const onQuestionEnded = (data) => {
      setStatus('question_ended');
      setCorrectIndex(data.correctIndex);
      if (Array.isArray(data.leaderboard)) {
        setLeaderboard(data.leaderboard);
      }
      if (typeof data.answeredCount === 'number') {
        setAnsweredCount(data.answeredCount);
      }
    };

    const onLeaderboard = (data) => {
      if (Array.isArray(data.leaderboard)) {
        setLeaderboard(data.leaderboard);
      }
      if (typeof data.answeredCount === 'number') {
        setAnsweredCount(data.answeredCount);
      }
    };

    const onQuizFinished = (data) => {
      setStatus('finished');
      setEndsAt(null);
      if (Array.isArray(data.leaderboard)) {
        setLeaderboard(data.leaderboard);
      }
    };

    const onErrorMessage = (data) => {
      if (data?.message) {
        setErrorMsg(data.message);
      }
    };

    socket.on('quiz-created', onQuizCreated);
    socket.on('player-joined', onPlayerJoined);
    socket.on('new-question', onNewQuestion);
    socket.on('question-ended', onQuestionEnded);
    socket.on('leaderboard', onLeaderboard);
    socket.on('quiz-finished', onQuizFinished);
    socket.on('error-message', onErrorMessage);

    return () => {
      socket.off('quiz-created', onQuizCreated);
      socket.off('player-joined', onPlayerJoined);
      socket.off('new-question', onNewQuestion);
      socket.off('question-ended', onQuestionEnded);
      socket.off('leaderboard', onLeaderboard);
      socket.off('quiz-finished', onQuizFinished);
      socket.off('error-message', onErrorMessage);
    };
  }, []);

  const handleCreateQuiz = () => {
    setErrorMsg('');
    socket.emit('create-quiz');
  };

  const handleNextQuestion = () => {
    setErrorMsg('');
    socket.emit('next-question', { roomCode });
  };

  const handleCopyCode = async () => {
    if (!roomCode) return;
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const connectedCount = players.filter((p) => p.connected).length;
  const isLastQuestion =
    totalQuestions > 0 && currentQuestionIndex + 1 >= totalQuestions;

  const statusLabels = {
    idle: 'Not Created',
    waiting: 'Waiting for Players',
    in_progress: 'Question Live',
    question_ended: 'Question Completed',
    finished: 'Quiz Finished',
  };

  if (status === 'idle') {
    return (
      <div className="center-stage">
        <div className="hero-card">
          <span className="eyebrow">Host Control Center</span>
          <h1>Launch a Live Quiz Room</h1>
          <p className="hero-subtitle">
            Create a room to generate a 6-character join code, broadcast timed
            10-second questions, and track scores in real time.
          </p>
          {errorMsg && (
            <div className="alert-error">
              <AlertCircle size={16} />
              <span>{errorMsg}</span>
            </div>
          )}
          <button
            type="button"
            className="btn-primary btn-lg"
            onClick={handleCreateQuiz}
          >
            <Play size={18} />
            Create Quiz
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="dashboard-grid">
      <div className="dashboard-main">
        {errorMsg && (
          <div className="alert-error">
            <AlertCircle size={16} />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="host-top-cards">
          <div className="room-code-card">
            <span className="card-label">Room Code</span>
            <div className="room-code-row">
              <span className="room-code-value" data-testid="host-room-code">
                {roomCode}
              </span>
              <div className="room-code-actions">
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={handleCopyCode}
                  title="Copy room code"
                >
                  {copied ? <Check size={16} /> : <Copy size={16} />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
                <a
                  href={`/?role=player&room=${encodeURIComponent(roomCode)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-ghost btn-link"
                  title="Open Player screen in a new tab"
                >
                  <ExternalLink size={15} />
                  Player Tab
                </a>
              </div>
            </div>
            <p className="card-hint">
              Open the Player tab (or share this code) so players can join and
              select answers.
            </p>
          </div>

          <div className="controls-card">
            <div className="controls-meta">
              <div>
                <span className="card-label">Quiz Status</span>
                <div className="status-row">
                  <Radio size={15} className="accent-icon" />
                  <span className="status-text">{statusLabels[status]}</span>
                </div>
              </div>
              <div>
                <span className="card-label">Progress</span>
                <div className="progress-text">
                  {currentQuestionIndex >= 0
                    ? `Question ${currentQuestionIndex + 1} / ${totalQuestions}`
                    : `0 / ${totalQuestions} Questions`}
                </div>
              </div>
            </div>

            <div className="controls-actions">
              {status === 'finished' ? (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={handleCreateQuiz}
                >
                  <Play size={17} />
                  Create New Quiz
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-primary"
                  disabled={status === 'in_progress'}
                  onClick={handleNextQuestion}
                >
                  {status === 'waiting' ? (
                    <>
                      <Play size={17} />
                      Start Quiz
                    </>
                  ) : isLastQuestion ? (
                    <>
                      <Flag size={17} />
                      Finish Quiz
                    </>
                  ) : (
                    <>
                      <SkipForward size={17} />
                      Next Question
                    </>
                  )}
                </button>
              )}

              {status === 'in_progress' && (
                <span className="submission-counter">
                  {answeredCount} / {players.length} answered
                </span>
              )}
            </div>
          </div>
        </div>

        {status === 'waiting' && (
          <div className="panel-card waiting-panel">
            <h3>Ready to Begin</h3>
            <p>
              {players.length === 0
                ? 'Waiting for players to join using the room code above.'
                : `${connectedCount} player${connectedCount === 1 ? '' : 's'} connected and ready. Click "Start Quiz" when you are ready.`}
            </p>
          </div>
        )}

        {status === 'finished' && (
          <div className="panel-card finished-panel">
            <Flag size={28} className="accent-icon" />
            <h2>Quiz Completed</h2>
            <p>
              All {totalQuestions} questions have been completed. Final rankings
              are shown on the leaderboard.
            </p>
          </div>
        )}

        {(status === 'in_progress' || status === 'question_ended') &&
          currentQuestion && (
            <QuestionCard
              key={currentQuestion.questionIndex}
              questionData={currentQuestion}
              endsAt={endsAt}
              isActive={status === 'in_progress'}
              questionEnded={status === 'question_ended'}
              correctIndex={correctIndex}
              clockOffsetMs={clockOffsetMs}
              readOnly
            />
          )}
      </div>

      <aside className="dashboard-sidebar">
        <div className="panel-card">
          <div className="panel-header">
            <div className="panel-title">
              <Users size={18} className="accent-icon" />
              <h3>Connected Players</h3>
            </div>
            <span className="badge badge-muted">
              {connectedCount} / {players.length} online
            </span>
          </div>

          {players.length === 0 ? (
            <p className="empty-state">No players connected yet.</p>
          ) : (
            <ul className="players-list">
              {players.map((p) => (
                <li key={p.playerId} className="player-row">
                  <div className="player-row-left">
                    <span
                      className={`status-dot ${p.connected ? 'dot-online' : 'dot-offline'}`}
                    />
                    <span className="player-name">{p.name}</span>
                  </div>
                  <div className="player-row-right">
                    {status === 'in_progress' && (
                      <span
                        className={`mini-pill ${
                          p.hasAnsweredCurrent ? 'mini-pill-done' : 'mini-pill-wait'
                        }`}
                      >
                        {p.hasAnsweredCurrent ? 'Answered' : 'Thinking'}
                      </span>
                    )}
                    {!p.connected && (
                      <span className="mini-pill mini-pill-off">Offline</span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <Leaderboard leaderboard={leaderboard} />
      </aside>
    </div>
  );
}
