export default function Avatar({ user, size = '' }) {
  if (!user) return null;
  const initials = user.name
    ? user.name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase()
    : '?';

  return (
    <span
      className={`avatar ${size}`.trim()}
      style={{ background: user.avatarColor || '#6366f1' }}
      title={user.name}
    >
      {initials}
    </span>
  );
}
