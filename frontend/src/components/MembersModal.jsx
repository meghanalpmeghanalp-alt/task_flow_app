import { useState } from 'react';
import Modal from './Modal';
import Avatar from './Avatar';
import api from '../api/axios';
import { useToast } from '../context/ToastContext';

export default function MembersModal({ project, members, isOwner, onClose, onMemberAdded, onMemberRemoved }) {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [inviting, setInviting] = useState(false);
  const { showToast } = useToast();

  const handleInvite = async (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    setInviting(true);
    setError('');
    try {
      const { data } = await api.post(`/projects/${project.id}/members`, { email: email.trim() });
      onMemberAdded(data.user);
      showToast(`${data.user.name} was added to the project`);
      setEmail('');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not add member');
    } finally {
      setInviting(false);
    }
  };

  const handleRemove = async (userId) => {
    if (!window.confirm('Remove this member from the project?')) return;
    await api.delete(`/projects/${project.id}/members/${userId}`);
    onMemberRemoved(userId);
  };

  return (
    <Modal title="Project members" onClose={onClose}>
      {isOwner && (
        <>
          {error && <div className="error-banner">{error}</div>}
          <form className="invite-row" onSubmit={handleInvite}>
            <input
              type="email"
              placeholder="teammate@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <button className="btn btn-accent btn-sm" disabled={inviting}>
              {inviting ? 'Adding…' : 'Add'}
            </button>
          </form>
        </>
      )}

      {members.map((m) => (
        <div className="member-row" key={m.id}>
          <Avatar user={m} size="sm" />
          <div className="info">
            <div className="name">{m.name}</div>
            <div className="email">{m.email}</div>
          </div>
          {m.id === project.ownerId ? (
            <span className="role-tag">Owner</span>
          ) : isOwner ? (
            <button className="btn btn-ghost btn-sm" onClick={() => handleRemove(m.id)}>Remove</button>
          ) : (
            <span className="role-tag">Member</span>
          )}
        </div>
      ))}
    </Modal>
  );
}
