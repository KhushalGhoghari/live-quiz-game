import { useEffect, useState } from 'react';
import { Zap, Shield, User } from 'lucide-react';
import { socket } from './socket';
import HostDashboard from './components/HostDashboard';
import PlayerDashboard from './components/PlayerDashboard';
import './App.css';

export default function App() {
  const [role, setRole] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('role') === 'host' ? 'host' : 'player';
  });
  const [serverConnected, setServerConnected] = useState(socket.connected);

  useEffect(() => {
    const onConnect = () => setServerConnected(true);
    const onDisconnect = () => setServerConnected(false);

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
    };
  }, []);

  return (
    <div className="app-shell">
      <header className="top-nav">
        <div className="nav-inner">
          <div className="brand">
            <div className="brand-icon">
              <Zap size={18} />
            </div>
            <span className="brand-name">PulseQuiz</span>
            <span
              className={`server-pill ${serverConnected ? 'server-up' : 'server-down'}`}
            >
              {serverConnected ? 'Server Live' : 'Connecting...'}
            </span>
          </div>

          <div className="role-switcher" role="tablist" aria-label="User role">
            <button
              type="button"
              role="tab"
              aria-selected={role === 'host'}
              className={`role-tab ${role === 'host' ? 'role-tab-active' : ''}`}
              onClick={() => setRole('host')}
            >
              <Shield size={15} />
              Host
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={role === 'player'}
              className={`role-tab ${role === 'player' ? 'role-tab-active' : ''}`}
              onClick={() => setRole('player')}
            >
              <User size={15} />
              Player
            </button>
          </div>
        </div>
      </header>

      <main className="main-container">
        {role === 'host' ? <HostDashboard /> : <PlayerDashboard />}
      </main>
    </div>
  );
}
