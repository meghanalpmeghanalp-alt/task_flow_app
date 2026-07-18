import { useEffect, useRef, useState } from 'react';
import Modal from './Modal';
import Avatar from './Avatar';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';

function formatDateTime(dateStr) {
  return new Date(dateStr).toLocaleString(undefined, {
    month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  });
}

export default function TaskDetailModal({ task, members, onClose, onUpdated, onDeleted }) {
  const { user } = useAuth();
  const { socket } = useSocket();
  const [comments, setComments] = useState([]);
  const [commentText, setCommentText] = useState('');
  const [loadingComments, setLoadingComments] = useState(true);
  const [posting, setPosting] = useState(false);
  const [saving, setSaving] = useState(false);
  const bottomRef = useRef(null);

  useEffect(() => {
    let active = true;
    setLoadingComments(true);
    api.get(`/tasks/${task.id}/comments`).then(({ data }) => {
      if (active) setComments(data.comments);
    }).finally(() => active && setLoadingComments(false));
    return () => { active = false; };
  }, [task.id]);

  // Live comment updates from other users viewing the same task
  useEffect(() => {
    if (!socket) return;
    const handleNewComment = (payload) => {
      if (payload.taskId === task.id) {
        setComments((prev) => (prev.some((c) => c.id === payload.comment.id) ? prev : [...prev, payload.comment]));
      }
    };
    const handleDeletedComment = (payload) => {
      if (payload.taskId === task.id) {
        setComments((prev) => prev.filter((c) => c.id !== payload.commentId));
      }
    };
    socket.on('comment:new', handleNewComment);
    socket.on('comment:deleted', handleDeletedComment);
    return () => {
      socket.off('comment:new', handleNewComment);
      socket.off('comment:deleted', handleDeletedComment);
    };
  }, [socket, task.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [comments.length]);

  const updateField = async (patch) => {
    setSaving(true);
    try {
      const { data } = await api.put(`/tasks/${task.id}`, patch);
      onUpdated(data.task);
    } finally {
      setSaving(false);
    }
  };

  const handlePostComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    setPosting(true);
    try {
      const { data } = await api.post(`/tasks/${task.id}/comments`, { text: commentText.trim() });
      setComments((prev) => (prev.some((c) => c.id === data.comment.id) ? prev : [...prev, data.comment]));
      setCommentText('');
    } finally {
      setPosting(false);
    }
  };

  const handleDeleteComment = async (commentId) => {
    await api.delete(`/comments/${commentId}`);
    setComments((prev) => prev.filter((c) => c.id !== commentId));
  };

  const handleDeleteTask = async () => {
    if (!window.confirm('Delete this task? This cannot be undone.')) return;
    await api.delete(`/tasks/${task.id}`);
    onDeleted(task.id);
  };

  return (
    <Modal title={task.title} onClose={onClose} wide>
      <div className="task-detail-meta">
        <div className="meta-item">
          <label>Status</label>
          <select
            value={task.status}
            onChange={(e) => updateField({ status: e.target.value })}
            disabled={saving}
          >
            <option value="todo">To Do</option>
            <option value="in-progress">In Progress</option>
            <option value="done">Done</option>
          </select>
        </div>
        <div className="meta-item">
          <label>Priority</label>
          <select
            value={task.priority}
            onChange={(e) => updateField({ priority: e.target.value })}
            disabled={saving}
          >
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
        </div>
        <div className="meta-item">
          <label>Assignee</label>
          <select
            value={task.assigneeId || ''}
            onChange={(e) => updateField({ assigneeId: e.target.value || null })}
            disabled={saving}
          >
            <option value="">Unassigned</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </select>
        </div>
        <div className="meta-item">
          <label>Due date</label>
          <input
            type="date"
            value={task.dueDate ? task.dueDate.slice(0, 10) : ''}
            onChange={(e) => updateField({ dueDate: e.target.value || null })}
            disabled={saving}
          />
        </div>
      </div>

      <div className="field">
        <label>Description</label>
        <textarea
          defaultValue={task.description}
          placeholder="No description yet"
          onBlur={(e) => {
            if (e.target.value !== task.description) updateField({ description: e.target.value });
          }}
        />
      </div>

      <div className="comments-section">
        <h4>Comments {comments.length > 0 && `(${comments.length})`}</h4>

        {loadingComments ? (
          <div className="spinner" style={{ margin: '10px auto' }} />
        ) : comments.length === 0 ? (
          <p style={{ color: 'var(--ink-faint)', fontSize: 13.5 }}>No comments yet — start the discussion below.</p>
        ) : (
          comments.map((c) => (
            <div className="comment" key={c.id}>
              <Avatar user={c.author} size="sm" />
              <div className="comment-body">
                <div className="comment-head">
                  <span className="comment-author">{c.author?.name}</span>
                  <span className="comment-time">{formatDateTime(c.createdAt)}</span>
                </div>
                <div className="comment-text">{c.text}</div>
                {c.userId === user.id && (
                  <button className="comment-delete" onClick={() => handleDeleteComment(c.id)}>Delete</button>
                )}
              </div>
            </div>
          ))
        )}
        <div ref={bottomRef} />

        <form className="comment-composer" onSubmit={handlePostComment}>
          <Avatar user={user} size="sm" />
          <textarea
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder="Write a comment…"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handlePostComment(e);
              }
            }}
          />
          <button type="submit" className="btn btn-accent btn-sm" disabled={posting || !commentText.trim()}>
            Send
          </button>
        </form>
      </div>

      <div style={{ marginTop: 22, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
        <button className="btn btn-danger btn-sm" onClick={handleDeleteTask}>Delete task</button>
      </div>
    </Modal>
  );
}
