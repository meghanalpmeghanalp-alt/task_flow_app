import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import Avatar from './Avatar';

export default function Sidebar({ projects }) {
  const { user, logout } = useAuth();
  const { connected } = useSocket();
  const navigate = useNavigate();

  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="logo-dot" />
        <span>Boardwalk</span>
      </div>

      <nav className="sidebar-nav">
        <NavLink to="/" end className={({ isActive }) => (isActive ? 'active' : '')}>
          🗂️ All projects
        </NavLink>

        <div className="sidebar-section-label" style={{ marginTop: 14 }}>Your projects</div>
        {projects && projects.length > 0 ? (
          projects.map((p) => (
            <NavLink
              key={p.id}
              to={`/projects/${p.id}`}
              className={({ isActive }) => (isActive ? 'active' : '')}
            >
              <span className="swatch" style={{ background: p.color }} />
              {p.name}
            </NavLink>
          ))
        ) : (
          <div style={{ padding: '6px 10px', fontSize: 12.5, color: 'rgba(255,255,255,0.4)' }}>
            No projects yet
          </div>
        )}

        <button className="nav-item" onClick={() => navigate('/?new=1')} style={{ marginTop: 8 }}>
          ＋ New project
        </button>
      </nav>

      <div style={{ padding: '0 6px' }}>
        <span className={`connection-dot ${connected ? 'online' : ''}`}>
          <span className="dot" /> {connected ? 'Live' : 'Connecting…'}
        </span>
      </div>

      <div className="sidebar-footer">
        <Avatar user={user} />
        <div className="user-info">
          <div className="user-name">{user?.name}</div>
          <div className="user-email">{user?.email}</div>
        </div>
        <button onClick={logout} title="Log out">⏻</button>
      </div>
    </aside>
  );
}
