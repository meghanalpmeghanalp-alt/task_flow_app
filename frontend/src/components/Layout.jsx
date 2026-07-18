import { useCallback, useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import NotificationBell from './NotificationBell';
import api from '../api/axios';

const TITLES = {
  '/': 'All projects',
};

export default function Layout() {
  const [projects, setProjects] = useState([]);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const location = useLocation();

  const refreshProjects = useCallback(async () => {
    const { data } = await api.get('/projects');
    setProjects(data.projects);
    return data.projects;
  }, []);

  useEffect(() => {
    refreshProjects().finally(() => setLoadingProjects(false));
  }, [refreshProjects]);

  const currentProject = projects.find((p) => location.pathname === `/projects/${p.id}`);
  const title = currentProject ? currentProject.name : (TITLES[location.pathname] || 'Boardwalk');

  return (
    <div className="app-shell">
      <Sidebar projects={projects} />
      <div className="main-content">
        <div className="topbar">
          <h1>{title}</h1>
          <div className="topbar-right">
            <NotificationBell />
          </div>
        </div>
        <div className="page-body">
          <Outlet context={{ projects, loadingProjects, refreshProjects }} />
        </div>
      </div>
    </div>
  );
}
