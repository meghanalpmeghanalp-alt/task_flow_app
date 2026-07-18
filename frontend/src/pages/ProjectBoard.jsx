import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useOutletContext, useParams } from 'react-router-dom';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { useToast } from '../context/ToastContext';
import TaskCard from '../components/TaskCard';
import NewTaskModal from '../components/NewTaskModal';
import TaskDetailModal from '../components/TaskDetailModal';
import MembersModal from '../components/MembersModal';
import Avatar from '../components/Avatar';

const COLUMNS = [
  { key: 'todo', label: 'To Do', dot: '#928e85' },
  { key: 'in-progress', label: 'In Progress', dot: '#c98a1c' },
  { key: 'done', label: 'Done', dot: '#2f8a5b' },
];

export default function ProjectBoard() {
  const { id } = useParams();
  const { user } = useAuth();
  const { socket, joinProject, leaveProject } = useSocket();
  const { showToast } = useToast();
  const { refreshProjects } = useOutletContext();
  const navigate = useNavigate();

  const [project, setProject] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [newTaskStatus, setNewTaskStatus] = useState(null);
  const [activeTask, setActiveTask] = useState(null);
  const [showMembers, setShowMembers] = useState(false);
  const [draggingId, setDraggingId] = useState(null);
  const [dragOverCol, setDragOverCol] = useState(null);

  // Load project + tasks whenever the project id changes
  useEffect(() => {
    let active = true;
    setLoading(true);
    setNotFound(false);

    Promise.all([
      api.get(`/projects/${id}`),
      api.get(`/projects/${id}/tasks`),
    ])
      .then(([projRes, taskRes]) => {
        if (!active) return;
        setProject(projRes.data.project);
        setTasks(taskRes.data.tasks);
      })
      .catch((err) => {
        if (err.response?.status === 404 || err.response?.status === 403) setNotFound(true);
      })
      .finally(() => active && setLoading(false));

    return () => { active = false; };
  }, [id]);

  // Join/leave the project's socket room for live board updates
  useEffect(() => {
    if (!id) return;
    joinProject(id);
    return () => leaveProject(id);
  }, [id, joinProject, leaveProject]);

  useEffect(() => {
    if (!socket) return;

    const onCreated = (task) => {
      if (task.projectId !== id) return;
      setTasks((prev) => (prev.some((t) => t.id === task.id) ? prev : [...prev, task]));
    };
    const onUpdated = (task) => {
      if (task.projectId !== id) return;
      setTasks((prev) => prev.map((t) => (t.id === task.id ? task : t)));
      setActiveTask((prev) => (prev && prev.id === task.id ? task : prev));
    };
    const onDeleted = ({ id: taskId, projectId }) => {
      if (projectId !== id) return;
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
      setActiveTask((prev) => (prev && prev.id === taskId ? null : prev));
    };
    const onMemberAdded = ({ projectId, user: newUser }) => {
      if (projectId !== id) return;
      setProject((prev) => (prev ? { ...prev, members: [...prev.members, newUser] } : prev));
    };
    const onMemberRemoved = ({ projectId, userId }) => {
      if (projectId !== id) return;
      setProject((prev) => (prev ? { ...prev, members: prev.members.filter((m) => m.id !== userId) } : prev));
    };

    socket.on('task:created', onCreated);
    socket.on('task:updated', onUpdated);
    socket.on('task:deleted', onDeleted);
    socket.on('project:member_added', onMemberAdded);
    socket.on('project:member_removed', onMemberRemoved);

    return () => {
      socket.off('task:created', onCreated);
      socket.off('task:updated', onUpdated);
      socket.off('task:deleted', onDeleted);
      socket.off('project:member_added', onMemberAdded);
      socket.off('project:member_removed', onMemberRemoved);
    };
  }, [socket, id]);

  const tasksByStatus = useMemo(() => {
    const grouped = { todo: [], 'in-progress': [], done: [] };
    tasks
      .slice()
      .sort((a, b) => a.position - b.position)
      .forEach((t) => grouped[t.status]?.push(t));
    return grouped;
  }, [tasks]);

  const isOwner = project && project.ownerId === user.id;

  const handleDragStart = (e, task) => {
    setDraggingId(task.id);
    e.dataTransfer.effectAllowed = 'move';
  };
  const handleDragEnd = () => {
    setDraggingId(null);
    setDragOverCol(null);
  };
  const handleDropOnColumn = async (status) => {
    setDragOverCol(null);
    const task = tasks.find((t) => t.id === draggingId);
    if (!task || task.status === status) return;

    // Optimistic update
    setTasks((prev) => prev.map((t) => (t.id === draggingId ? { ...t, status } : t)));
    try {
      await api.put(`/tasks/${draggingId}`, { status });
    } catch {
      // revert on failure
      setTasks((prev) => prev.map((t) => (t.id === draggingId ? { ...t, status: task.status } : t)));
      showToast('Could not move task — please try again');
    }
  };

  const handleTaskCreated = (task) => {
    setTasks((prev) => (prev.some((t) => t.id === task.id) ? prev : [...prev, task]));
    setNewTaskStatus(null);
  };
  const handleTaskUpdated = (task) => {
    setTasks((prev) => prev.map((t) => (t.id === task.id ? task : t)));
    setActiveTask(task);
  };
  const handleTaskDeleted = (taskId) => {
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
    setActiveTask(null);
  };

  if (loading) return <div className="spinner" style={{ margin: '80px auto' }} />;

  if (notFound) {
    return (
      <div className="empty-state">
        <div className="empty-icon">🚫</div>
        <h3>Project not found</h3>
        <p>It may have been deleted, or you don't have access to it.</p>
        <button className="btn btn-accent" style={{ marginTop: 16 }} onClick={() => navigate('/')}>
          Back to dashboard
        </button>
      </div>
    );
  }

  const members = project.members || [];

  return (
    <div>
      <div className="board-meta">
        <div>
          {project.description && <p className="desc">{project.description}</p>}
        </div>
        <div className="members-row">
          <div className="avatar-stack">
            {members.slice(0, 5).map((m) => <Avatar key={m.id} user={m} size="sm" />)}
          </div>
          <button className="btn btn-ghost btn-sm" onClick={() => setShowMembers(true)}>
            👥 Members ({members.length})
          </button>
        </div>
      </div>

      <div className="board">
        {COLUMNS.map((col) => (
          <div
            key={col.key}
            className={`board-column ${dragOverCol === col.key ? 'drag-over' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setDragOverCol(col.key); }}
            onDragLeave={() => setDragOverCol((c) => (c === col.key ? null : c))}
            onDrop={(e) => { e.preventDefault(); handleDropOnColumn(col.key); }}
          >
            <div className="column-header">
              <span className="dot" style={{ background: col.dot }} />
              <h4>{col.label}</h4>
              <span className="count">{tasksByStatus[col.key].length}</span>
            </div>
            <div className="column-body">
              {tasksByStatus[col.key].map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  dragging={draggingId === task.id}
                  onDragStart={handleDragStart}
                  onDragEnd={handleDragEnd}
                  onClick={setActiveTask}
                />
              ))}
            </div>
            <button className="add-task-btn" onClick={() => setNewTaskStatus(col.key)}>
              ＋ Add a task
            </button>
          </div>
        ))}
      </div>

      {newTaskStatus && (
        <NewTaskModal
          projectId={id}
          status={newTaskStatus}
          members={members}
          onClose={() => setNewTaskStatus(null)}
          onCreated={handleTaskCreated}
        />
      )}

      {activeTask && (
        <TaskDetailModal
          task={activeTask}
          members={members}
          onClose={() => setActiveTask(null)}
          onUpdated={handleTaskUpdated}
          onDeleted={handleTaskDeleted}
        />
      )}

      {showMembers && (
        <MembersModal
          project={project}
          members={members}
          isOwner={isOwner}
          onClose={() => setShowMembers(false)}
          onMemberAdded={(u) => setProject((prev) => ({ ...prev, members: [...prev.members, u] }))}
          onMemberRemoved={(uid) => setProject((prev) => ({ ...prev, members: prev.members.filter((m) => m.id !== uid) }))}
        />
      )}
    </div>
  );
}
