interface UserAvatarProps {
  username: string;
  avatarUrl?: string | null;
  size?: 'sm' | 'md' | 'lg';
  isAdmin?: boolean;
}

export function UserAvatar({
  username,
  avatarUrl,
  size = 'md',
  isAdmin = false,
}: UserAvatarProps) {
  const dims =
    size === 'sm' ? 'w-7 h-7 text-xs' : size === 'lg' ? 'w-14 h-14 text-lg' : 'w-9 h-9 text-sm';

  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={`@${username}`}
        referrerPolicy="no-referrer"
        className={`${dims} rounded-full object-cover border ${
          isAdmin ? 'border-emerald-400/60' : 'border-emerald-900/60'
        } shrink-0`}
      />
    );
  }

  const initial = (username?.[0] || 'U').toUpperCase();
  return (
    <div
      className={`${dims} rounded-full flex items-center justify-center font-semibold shrink-0 border ${
        isAdmin
          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
          : 'bg-[#122019] text-emerald-300 border-[#21382C]'
      }`}
    >
      {initial}
    </div>
  );
}
