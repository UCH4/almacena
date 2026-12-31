export function getUserName(uid, membersInfo) {
  const info = membersInfo?.[uid];
  if (!info) return uid ? 'Ex miembro' : '';
  return `${info.emoji ? `${info.emoji} ` : ''}${info.name || info.nickname || info.displayName || 'Miembro'}`;
}
