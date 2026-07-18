import Avatar from './Avatar';

function formatDue(dateStr) {
  const d = new Date(dateStr);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export default function TaskCard({ task, onClick, onDragStart, onDragEnd, dragging }) {
  const isOverdue = task.dueDate && new Date(task.dueDate) < new Date() && task.status !== 'done';
  const commentCount = task.commentCount ?? task.comments?.length ?? null;

  return (
    <div
      className={`task-card ${dragging ? 'dragging' : ''}`}
      draggable
      onDragStart={(e) => onDragStart(e, task)}
      onDragEnd={onDragEnd}
      onClick={() => onClick(task)}
    >
      <span className={`priority-tag priority-${task.priority}`}>{task.priority}</span>
      <div className="task-title">{task.title}</div>
      <div className="task-footer">
        <div className="task-meta-left">
          {task.dueDate && (
            <span className={`due-badge ${isOverdue ? 'overdue' : ''}`}>
              📅 {formatDue(task.dueDate)}
            </span>
          )}
          {commentCount != null && commentCount > 0 && (
            <span className="comment-count">💬 {commentCount}</span>
          )}
        </div>
        {task.assignee && <Avatar user={task.assignee} size="sm" />}
      </div>
    </div>
  );
}
