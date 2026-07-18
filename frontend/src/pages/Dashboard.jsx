import { useEffect, useState } from 'react';
import { useNavigate, useOutletContext, useSearchParams } from 'react-router-dom';
import NewProjectModal from '../components/NewProjectModal';
import { useAuth } from '../context/AuthContext';

export default function Dashboard() {
  const { projects, loadingProjects, refreshProjects } = useOutletContext();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [showNew, setShowNew] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setShowNew(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const handleCreated = async (project) => {
    setShowNew(false);
    await refreshProjects();
    navigate(`/projects/${project.id}`);
  };

  const firstName = user?.name?.split(' ')[0];

  return (
    <div>
      <div className="dash-header">
        <div>
          <h2>Welcome back, {firstName}</h2>
          <p>{projects.length} {projects.length === 1 ? 'project' : 'projects'} on your board</p>
        </div>
        <button className="btn btn-accent" onClick={() => setShowNew(true)}>＋ New project</button>
      </div>

      {loadingProjects ? (
        <div className="spinner" style={{ margin: '60px auto' }} />
      ) : projects.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">🗂️</div>
          <h3>No projects yet</h3>
          <p>Create your first project to start assigning tasks and collaborating.</p>
          <button className="btn btn-accent" style={{ marginTop: 16 }} onClick={() => setShowNew(true)}>
            ＋ Create a project
          </button>
        </div>
      ) : (
        <div className="project-grid">
          {projects.map((p) => (
            <div className="project-card" key={p.id} onClick={() => navigate(`/projects/${p.id}`)}>
              <div className="stripe" style={{ background: p.color }} />
              <div>
                <h3>{p.name}</h3>
                {p.description && <p>{p.description}</p>}
              </div>
              <div className="meta-row">
                <span className="task-count">Open board →</span>
              </div>
            </div>
          ))}
          <button className="new-project-card" onClick={() => setShowNew(true)}>
            <span className="plus">＋</span>
            New project
          </button>
        </div>
      )}

      {showNew && (
        <NewProjectModal onClose={() => setShowNew(false)} onCreated={handleCreated} />
      )}
    </div>
  );
}
