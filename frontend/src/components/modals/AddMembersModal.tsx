import React, { useEffect, useState } from 'react';
import { Check, Loader2, Search, UserPlus, X } from 'lucide-react';
import { useDebounce } from '../../hooks/useDebounce';
import { conversationService, userService } from '../../services/endpoints';
import { extractApiError } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { useSocket } from '../../context/SocketContext';
import { Avatar } from '../common/Avatar';
import { UserRowSkeleton } from '../common/Skeletons';
import type { Conversation, User } from '../../types';

interface AddMembersModalProps {
  open: boolean;
  conversation: Conversation;
  onClose: () => void;
  onUpdated: (conversation: Conversation) => void;
}

export const AddMembersModal: React.FC<AddMembersModalProps> = ({
  open,
  conversation,
  onClose,
  onUpdated,
}) => {
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounce(query, 280);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [submitting, setSubmitting] = useState(false);
  const toast = useToast();
  const { isUserOnline } = useSocket();

  const existingIds = new Set(conversation.participants.map((p) => p.id));

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    userService
      .searchUsers(debouncedQuery, 30)
      .then((res) => {
        if (active) setUsers(res.filter((u) => !existingIds.has(u.id)));
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, debouncedQuery, conversation.id]);

  if (!open) return null;

  const toggle = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleAdd = async () => {
    if (selectedIds.size === 0) return;
    setSubmitting(true);
    try {
      const updated = await conversationService.addMembers(conversation.id, Array.from(selectedIds));
      toast.success(`Added ${selectedIds.size} member(s) to ${conversation.name}.`);
      onUpdated(updated);
      setSelectedIds(new Set());
      setQuery('');
      onClose();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to add members.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl bg-nex-card border border-nex-border shadow-card overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-nex-border">
          <div className="flex items-center gap-2.5">
            <UserPlus className="h-5 w-5 text-nex-indigo" />
            <h2 className="text-base font-semibold text-nex-text">Add Members</h2>
          </div>
          <button onClick={onClose} className="text-nex-muted hover:text-nex-text">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div className="relative">
            <Search className="h-4 w-4 text-nex-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search users to add..."
              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-nex-secondary border border-nex-border text-sm text-nex-text placeholder:text-nex-muted/70 focus:outline-none focus:border-nex-indigo"
            />
          </div>

          <div className="max-h-64 overflow-y-auto space-y-1 pr-1">
            {loading ? (
              <UserRowSkeleton />
            ) : users.length === 0 ? (
              <p className="text-xs text-nex-muted text-center py-8">
                No additional users available to add.
              </p>
            ) : (
              users.map((u) => {
                const selected = selectedIds.has(u.id);
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => toggle(u.id)}
                    className={`w-full flex items-center gap-3 p-2.5 rounded-xl transition-colors text-left ${
                      selected
                        ? 'bg-nex-indigo/15 border border-nex-indigo/30'
                        : 'hover:bg-nex-hover border border-transparent'
                    }`}
                  >
                    <Avatar
                      name={u.name}
                      src={u.profileImage}
                      size="sm"
                      showStatus
                      online={isUserOnline(u.id) || Boolean(u.isOnline)}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-nex-text truncate">{u.name}</p>
                      <p className="text-xs text-nex-muted truncate">{u.email}</p>
                    </div>
                    <div
                      className={`h-5 w-5 rounded-md flex items-center justify-center border ${
                        selected
                          ? 'bg-nex-indigo border-nex-indigo text-white'
                          : 'border-nex-border bg-nex-secondary'
                      }`}
                    >
                      {selected && <Check className="h-3.5 w-3.5" />}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-nex-border">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm text-nex-muted hover:text-nex-text border border-nex-border"
            >
              Cancel
            </button>
            <button
              onClick={handleAdd}
              disabled={selectedIds.size === 0 || submitting}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white nex-gradient disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Add ({selectedIds.size})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
