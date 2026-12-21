import React, { useEffect, useRef, useState } from 'react';
import { Camera, Check, Loader2, Search, Users, X } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { createGroupSchema, type CreateGroupFormValues } from '../../schemas';
import { useDebounce } from '../../hooks/useDebounce';
import { conversationService, userService } from '../../services/endpoints';
import { extractApiError } from '../../services/api';
import { useSocket } from '../../context/SocketContext';
import { useToast } from '../../context/ToastContext';
import { Avatar } from '../common/Avatar';
import { UserRowSkeleton } from '../common/Skeletons';
import { IMAGE_UPLOAD_ACCEPT } from '../../utils/format';
import type { Conversation, User } from '../../types';

interface CreateGroupModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (conversation: Conversation) => void;
}

export const CreateGroupModal: React.FC<CreateGroupModalProps> = ({ open, onClose, onCreated }) => {
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounce(query, 280);
  const [users, setUsers] = useState<User[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [selectedUsers, setSelectedUsers] = useState<Map<string, User>>(new Map());
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [memberError, setMemberError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { isUserOnline } = useSocket();
  const toast = useToast();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateGroupFormValues>({
    resolver: zodResolver(createGroupSchema),
    defaultValues: { name: '', description: '' },
  });

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoadingUsers(true);
    userService
      .searchUsers(debouncedQuery, 30)
      .then((list) => {
        if (active) setUsers(list);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingUsers(false);
      });
    return () => {
      active = false;
    };
  }, [open, debouncedQuery]);

  useEffect(() => {
    return () => {
      if (imagePreview) URL.revokeObjectURL(imagePreview);
    };
  }, [imagePreview]);

  if (!open) return null;

  const toggleUser = (user: User) => {
    setMemberError(null);
    setSelectedUsers((prev) => {
      const next = new Map(prev);
      if (next.has(user.id)) next.delete(user.id);
      else next.set(user.id, user);
      return next;
    });
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Group image must be 5 MB or smaller.');
      return;
    }
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const handleClose = () => {
    reset();
    setQuery('');
    setSelectedUsers(new Map());
    setMemberError(null);
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setImageFile(null);
    setImagePreview('');
    onClose();
  };

  const onSubmit = async (values: CreateGroupFormValues) => {
    if (selectedUsers.size === 0) {
      setMemberError('Please select at least one member to create a group.');
      return;
    }
    setSubmitting(true);
    try {
      const conversation = await conversationService.createGroup({
        name: values.name,
        description: values.description,
        memberIds: Array.from(selectedUsers.keys()),
        imageFile,
      });
      toast.success(`Group "${conversation.name}" created!`);
      onCreated(conversation);
      handleClose();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to create group.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl bg-nex-card border border-nex-border shadow-card overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-nex-border shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-nex-violet/15 text-nex-violet flex items-center justify-center">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-nex-text">Create Group</h2>
              <p className="text-xs text-nex-muted">Collaborate with multiple team members</p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="p-1.5 rounded-lg text-nex-muted hover:text-nex-text hover:bg-nex-hover"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col flex-1 overflow-hidden">
          <div className="p-5 space-y-4 overflow-y-auto flex-1">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="relative h-16 w-16 rounded-2xl bg-nex-secondary border border-dashed border-nex-border hover:border-nex-indigo flex items-center justify-center overflow-hidden shrink-0 transition-colors"
                title="Upload group image"
              >
                {imagePreview ? (
                  <img src={imagePreview} alt="Group preview" className="h-full w-full object-cover" />
                ) : (
                  <Camera className="h-6 w-6 text-nex-muted" />
                )}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept={IMAGE_UPLOAD_ACCEPT}
                onChange={handleImageChange}
                className="hidden"
              />
              <div className="flex-1 space-y-1">
                <label className="text-xs font-medium text-nex-muted">Group Name *</label>
                <input
                  {...register('name')}
                  placeholder="e.g. Engineering Core"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-nex-secondary border border-nex-border text-sm text-nex-text placeholder:text-nex-muted/70 focus:outline-none focus:border-nex-indigo"
                />
                {errors.name && <p className="text-xs text-nex-error">{errors.name.message}</p>}
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-nex-muted">Description (optional)</label>
              <textarea
                {...register('description')}
                rows={2}
                placeholder="What is this group about?"
                className="mt-1 w-full px-3.5 py-2 rounded-xl bg-nex-secondary border border-nex-border text-sm text-nex-text placeholder:text-nex-muted/70 focus:outline-none focus:border-nex-indigo resize-none"
              />
              {errors.description && (
                <p className="text-xs text-nex-error mt-1">{errors.description.message}</p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-nex-muted">
                  Select Members ({selectedUsers.size} selected) *
                </label>
              </div>

              {selectedUsers.size > 0 && (
                <div className="flex flex-wrap gap-1.5 mb-2.5">
                  {Array.from(selectedUsers.values()).map((u) => (
                    <span
                      key={u.id}
                      className="inline-flex items-center gap-1.5 pl-2 pr-1.5 py-1 rounded-full bg-nex-indigo/15 border border-nex-indigo/30 text-xs text-nex-text"
                    >
                      {u.name}
                      <button
                        type="button"
                        onClick={() => toggleUser(u)}
                        className="text-nex-muted hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <div className="relative mb-2">
                <Search className="h-4 w-4 text-nex-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter users by name or email..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-nex-secondary border border-nex-border text-sm text-nex-text placeholder:text-nex-muted/70 focus:outline-none focus:border-nex-indigo"
                />
              </div>

              {memberError && <p className="text-xs text-nex-error mb-2">{memberError}</p>}

              <div className="max-h-48 overflow-y-auto space-y-1 pr-1 rounded-xl border border-nex-border/60 p-1.5 bg-nex-secondary/40">
                {loadingUsers ? (
                  <UserRowSkeleton />
                ) : users.length === 0 ? (
                  <p className="text-xs text-nex-muted text-center py-6">No matching users found.</p>
                ) : (
                  users.map((u) => {
                    const selected = selectedUsers.has(u.id);
                    const online = isUserOnline(u.id) || Boolean(u.isOnline);
                    return (
                      <button
                        type="button"
                        key={u.id}
                        onClick={() => toggleUser(u)}
                        className={`w-full flex items-center gap-3 p-2 rounded-lg transition-colors text-left ${
                          selected
                            ? 'bg-nex-indigo/15 border border-nex-indigo/30'
                            : 'hover:bg-nex-hover border border-transparent'
                        }`}
                      >
                        <Avatar name={u.name} src={u.profileImage} size="sm" showStatus online={online} />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-nex-text truncate">{u.name}</p>
                          <p className="text-xs text-nex-muted truncate">{u.email}</p>
                        </div>
                        <div
                          className={`h-5 w-5 rounded-md flex items-center justify-center border transition-colors ${
                            selected
                              ? 'bg-nex-indigo border-nex-indigo text-white'
                              : 'border-nex-border bg-nex-card'
                          }`}
                        >
                          {selected && <Check className="h-3.5 w-3.5" />}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 px-5 py-4 border-t border-nex-border shrink-0 bg-nex-secondary/40">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 rounded-xl text-sm font-medium text-nex-muted hover:text-nex-text border border-nex-border hover:bg-nex-hover transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold text-white nex-gradient shadow-glow hover:opacity-95 transition-opacity disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Create Group
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
