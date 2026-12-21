import React, { useEffect, useState } from 'react';
import { Loader2, MessageSquarePlus, Search, X } from 'lucide-react';
import { useDebounce } from '../../hooks/useDebounce';
import { userService } from '../../services/endpoints';
import { extractApiError } from '../../services/api';
import { useSocket } from '../../context/SocketContext';
import { Avatar } from '../common/Avatar';
import { UserRowSkeleton } from '../common/Skeletons';
import type { User } from '../../types';

interface NewChatModalProps {
  open: boolean;
  onClose: () => void;
  onSelectUser: (user: User) => Promise<void> | void;
}

export const NewChatModal: React.FC<NewChatModalProps> = ({ open, onClose, onSelectUser }) => {
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounce(query, 280);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [startingUserId, setStartingUserId] = useState<string | null>(null);
  const { isUserOnline } = useSocket();

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    setError(null);

    userService
      .searchUsers(debouncedQuery, 30)
      .then((res) => {
        if (active) setUsers(res);
      })
      .catch((err) => {
        if (active) setError(extractApiError(err, 'Failed to load users.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open, debouncedQuery]);

  if (!open) return null;

  const handleSelect = async (user: User) => {
    setStartingUserId(user.id);
    try {
      await onSelectUser(user);
      setQuery('');
      onClose();
    } finally {
      setStartingUserId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl bg-nex-card border border-nex-border shadow-card overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-nex-border">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-nex-indigo/15 text-nex-indigo flex items-center justify-center">
              <MessageSquarePlus className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-nex-text">New Conversation</h2>
              <p className="text-xs text-nex-muted">Search registered users to start chatting</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-nex-muted hover:text-nex-text hover:bg-nex-hover transition-colors"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4">
          <div className="relative">
            <Search className="h-4 w-4 text-nex-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name or email..."
              autoFocus
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-nex-secondary border border-nex-border text-sm text-nex-text placeholder:text-nex-muted/70 focus:outline-none focus:border-nex-indigo focus:ring-1 focus:ring-nex-indigo/40"
            />
          </div>

          <div className="mt-4 max-h-80 overflow-y-auto space-y-1 pr-1">
            {loading && <UserRowSkeleton />}
            {!loading && error && (
              <p className="text-sm text-nex-error text-center py-6">{error}</p>
            )}
            {!loading && !error && users.length === 0 && (
              <div className="text-center py-10">
                <Search className="h-8 w-8 text-nex-muted/50 mx-auto mb-2" />
                <p className="text-sm font-medium text-nex-text">No users found</p>
                <p className="text-xs text-nex-muted mt-1">
                  {query ? 'Try a different name or email address.' : 'Register another account to start messaging.'}
                </p>
              </div>
            )}
            {!loading &&
              !error &&
              users.map((u) => {
                const online = isUserOnline(u.id) || Boolean(u.isOnline);
                const busy = startingUserId === u.id;
                return (
                  <button
                    key={u.id}
                    onClick={() => handleSelect(u)}
                    disabled={Boolean(startingUserId)}
                    className="w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-nex-hover transition-colors text-left disabled:opacity-60"
                  >
                    <Avatar name={u.name} src={u.profileImage} size="md" showStatus online={online} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-nex-text truncate">{u.name}</p>
                      <p className="text-xs text-nex-muted truncate">{u.email}</p>
                    </div>
                    {busy ? (
                      <Loader2 className="h-4 w-4 text-nex-indigo animate-spin shrink-0" />
                    ) : (
                      <span
                        className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                          online
                            ? 'bg-nex-online/15 text-nex-online'
                            : 'bg-nex-secondary text-nex-muted border border-nex-border'
                        }`}
                      >
                        {online ? 'Online' : 'Offline'}
                      </span>
                    )}
                  </button>
                );
              })}
          </div>
        </div>
      </div>
    </div>
  );
};
