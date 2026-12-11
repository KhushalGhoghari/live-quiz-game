import { Trophy } from 'lucide-react';

export default function Leaderboard({ leaderboard = [], currentPlayerId = null }) {
  return (
    <div className="panel-card">
      <div className="panel-header">
        <div className="panel-title">
          <Trophy size={18} className="accent-icon" />
          <h3>Live Leaderboard</h3>
        </div>
        <span className="badge badge-muted">{leaderboard.length} players</span>
      </div>

      {leaderboard.length === 0 ? (
        <p className="empty-state">No players have joined yet.</p>
      ) : (
        <ul className="leaderboard-list">
          {leaderboard.map((entry) => {
            const isSelf = currentPlayerId && entry.playerId === currentPlayerId;
            return (
              <li
                key={entry.playerId}
                className={`leaderboard-item ${isSelf ? 'leaderboard-item-self' : ''}`}
              >
                <div className="leaderboard-left">
                  <span className={`rank-pill rank-${entry.rank <= 3 ? entry.rank : 'other'}`}>
                    #{entry.rank}
                  </span>
                  <span
                    className={`status-dot ${entry.connected ? 'dot-online' : 'dot-offline'}`}
                    title={entry.connected ? 'Connected' : 'Disconnected'}
                  />
                  <span className="player-name">
                    {entry.name}
                    {isSelf ? ' (You)' : ''}
                  </span>
                </div>
                <span className="player-score">{entry.score.toLocaleString()} pts</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
