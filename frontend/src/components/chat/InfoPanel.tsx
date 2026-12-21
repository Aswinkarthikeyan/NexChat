import React, { useEffect, useState } from 'react';
import {
  Check,
  Download,
  Edit3,
  FileText,
  Image as ImageIcon,
  LogOut,
  Mail,
  Shield,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { Avatar } from '../common/Avatar';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { useToast } from '../../context/ToastContext';
import { conversationService, messageService } from '../../services/endpoints';
import { extractApiError } from '../../services/api';
import {
  formatFileSize,
  formatLastSeen,
  getConversationAvatar,
  getConversationTitle,
  getOtherParticipant,
  resolveAssetUrl,
} from '../../utils/format';
import type { Conversation, SharedMediaItem, User } from '../../types';

interface InfoPanelProps {
  conversation: Conversation;
  mediaRefreshTrigger: number;
  onClose: () => void;
  onOpenAddMembers: () => void;
  onImageClick: (url: string, title: string) => void;
  onConversationUpdated: (conversation: Conversation) => void;
  onConversationRemoved: (conversationId: string) => void;
}

export const InfoPanel: React.FC<InfoPanelProps> = ({
  conversation,
  mediaRefreshTrigger,
  onClose,
  onOpenAddMembers,
  onImageClick,
  onConversationUpdated,
  onConversationRemoved,
}) => {
  const { user } = useAuth();
  const { isUserOnline, getLastSeen } = useSocket();
  const toast = useToast();

  const [activeTab, setActiveTab] = useState<'images' | 'files'>('images');
  const [images, setImages] = useState<SharedMediaItem[]>([]);
  const [files, setFiles] = useState<SharedMediaItem[]>([]);
  const [loadingMedia, setLoadingMedia] = useState(false);

  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState(conversation.name);
  const [editDesc, setEditDesc] = useState(conversation.description);
  const [savingGroup, setSavingGroup] = useState(false);

  const [memberToRemove, setMemberToRemove] = useState<User | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  const currentUserId = user?.id || '';
  const isGroup = conversation.type === 'group';
  const isAdmin = isGroup && conversation.admins.includes(currentUserId);
  const other = getOtherParticipant(conversation, currentUserId);
  const title = getConversationTitle(conversation, currentUserId);
  const avatar = getConversationAvatar(conversation, currentUserId);
  const otherOnline = other ? isUserOnline(other.id) || Boolean(other.isOnline) : false;

  useEffect(() => {
    setEditName(conversation.name);
    setEditDesc(conversation.description);
    setEditing(false);
  }, [conversation.id, conversation.name, conversation.description]);

  useEffect(() => {
    let active = true;
    setLoadingMedia(true);
    messageService
      .getSharedMedia(conversation.id)
      .then((res) => {
        if (!active) return;
        setImages(res.images);
        setFiles(res.files);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingMedia(false);
      });
    return () => {
      active = false;
    };
  }, [conversation.id, mediaRefreshTrigger]);

  const handleSaveGroup = async () => {
    if (editName.trim().length < 2) {
      toast.error('Group name must be at least 2 characters.');
      return;
    }
    setSavingGroup(true);
    try {
      const updated = await conversationService.updateGroup(conversation.id, {
        name: editName.trim(),
        description: editDesc.trim(),
      });
      onConversationUpdated(updated);
      setEditing(false);
      toast.success('Group details updated.');
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to update group.'));
    } finally {
      setSavingGroup(false);
    }
  };

  const handleRemoveMember = async () => {
    if (!memberToRemove) return;
    setActionBusy(true);
    try {
      const res = await conversationService.removeMember(conversation.id, memberToRemove.id);
      toast.success(`Removed ${memberToRemove.name} from the group.`);
      if (res.conversation) onConversationUpdated(res.conversation);
      setMemberToRemove(null);
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to remove member.'));
    } finally {
      setActionBusy(false);
    }
  };

  const handleLeaveGroup = async () => {
    setActionBusy(true);
    try {
      await conversationService.leaveGroup(conversation.id);
      toast.success(`You left "${conversation.name}".`);
      setConfirmLeave(false);
      onConversationRemoved(conversation.id);
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to leave group.'));
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <aside className="w-full lg:w-[300px] xl:w-[320px] h-full bg-nex-secondary border-l border-nex-border flex flex-col shrink-0 overflow-hidden">
      <div className="h-16 px-4 border-b border-nex-border flex items-center justify-between shrink-0">
        <h3 className="text-sm font-semibold text-nex-text">
          {isGroup ? 'Group Info' : 'Contact Info'}
        </h3>
        <button
          onClick={onClose}
          className="p-1.5 rounded-lg text-nex-muted hover:text-nex-text hover:bg-nex-hover"
          aria-label="Close info panel"
        >
          <X className="h-4.5 w-4.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* Profile / Group Header */}
        <div className="flex flex-col items-center text-center">
          <Avatar
            name={title}
            src={avatar}
            size="xl"
            isGroup={isGroup}
            showStatus={!isGroup}
            online={otherOnline}
          />

          {isGroup && editing ? (
            <div className="w-full mt-3 space-y-2 text-left">
              <input
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-nex-card border border-nex-border text-sm text-nex-text focus:outline-none focus:border-nex-indigo"
                placeholder="Group name"
              />
              <textarea
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                rows={2}
                className="w-full px-3 py-2 rounded-xl bg-nex-card border border-nex-border text-xs text-nex-text focus:outline-none focus:border-nex-indigo resize-none"
                placeholder="Description"
              />
              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setEditing(false)}
                  className="px-3 py-1 rounded-lg text-xs text-nex-muted hover:text-nex-text"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveGroup}
                  disabled={savingGroup}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-medium text-white nex-gradient"
                >
                  <Check className="h-3.5 w-3.5" />
                  Save
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-1.5 mt-3">
                <h4 className="text-base font-bold text-nex-text">{title}</h4>
                {isAdmin && (
                  <button
                    onClick={() => setEditing(true)}
                    title="Edit group details"
                    className="p-1 rounded-lg text-nex-muted hover:text-nex-indigo"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {isGroup ? (
                <p className="text-xs text-nex-muted mt-1 leading-relaxed">
                  {conversation.description || `${conversation.participants.length} members`}
                </p>
              ) : (
                <>
                  <p
                    className={`text-xs mt-1 font-medium ${
                      otherOnline ? 'text-nex-online' : 'text-nex-muted'
                    }`}
                  >
                    {otherOnline
                      ? 'Online now'
                      : formatLastSeen(getLastSeen(other?.id, other?.lastSeen))}
                  </p>
                  {other?.email && (
                    <div className="mt-3 w-full rounded-xl bg-nex-card border border-nex-border p-3 text-left flex items-center gap-2.5">
                      <Mail className="h-4 w-4 text-nex-indigo shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[10px] uppercase tracking-wider text-nex-muted">Email</p>
                        <p className="text-xs text-nex-text truncate">{other.email}</p>
                      </div>
                    </div>
                  )}
                  {other?.bio && (
                    <div className="mt-2 w-full rounded-xl bg-nex-card border border-nex-border p-3 text-left">
                      <p className="text-[10px] uppercase tracking-wider text-nex-muted mb-0.5">
                        About
                      </p>
                      <p className="text-xs text-nex-text leading-relaxed">{other.bio}</p>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>

        {/* Group members list */}
        {isGroup && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-nex-muted">
                Members ({conversation.participants.length})
              </span>
              {isAdmin && (
                <button
                  onClick={onOpenAddMembers}
                  className="inline-flex items-center gap-1 text-xs font-medium text-nex-indigo hover:text-nex-violet"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Add
                </button>
              )}
            </div>

            <div className="space-y-1 max-h-56 overflow-y-auto pr-1">
              {conversation.participants.map((member) => {
                const memberIsAdmin = conversation.admins.includes(member.id);
                const online = isUserOnline(member.id) || Boolean(member.isOnline);
                const canRemove = isAdmin && member.id !== currentUserId;
                return (
                  <div
                    key={member.id}
                    className="flex items-center gap-2.5 p-2 rounded-xl bg-nex-card/60 border border-nex-border/60"
                  >
                    <Avatar
                      name={member.name}
                      src={member.profileImage}
                      size="xs"
                      showStatus
                      online={online}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium text-nex-text truncate">
                        {member.name} {member.id === currentUserId && '(You)'}
                      </p>
                      {memberIsAdmin && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] text-nex-violet font-medium">
                          <Shield className="h-2.5 w-2.5" />
                          Admin
                        </span>
                      )}
                    </div>
                    {canRemove && (
                      <button
                        onClick={() => setMemberToRemove(member)}
                        title={`Remove ${member.name}`}
                        className="p-1 rounded-lg text-nex-muted hover:text-nex-error hover:bg-nex-error/10 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Shared media & files */}
        <div className="space-y-2.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-nex-muted">
            Shared Media & Files
          </span>

          <div className="flex gap-1 p-1 rounded-xl bg-nex-card border border-nex-border">
            <button
              onClick={() => setActiveTab('images')}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                activeTab === 'images'
                  ? 'bg-nex-indigo text-white'
                  : 'text-nex-muted hover:text-nex-text'
              }`}
            >
              <ImageIcon className="h-3.5 w-3.5" />
              Photos ({images.length})
            </button>
            <button
              onClick={() => setActiveTab('files')}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                activeTab === 'files'
                  ? 'bg-nex-indigo text-white'
                  : 'text-nex-muted hover:text-nex-text'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              Files ({files.length})
            </button>
          </div>

          {loadingMedia ? (
            <p className="text-xs text-nex-muted text-center py-6">Loading media...</p>
          ) : activeTab === 'images' ? (
            images.length === 0 ? (
              <p className="text-xs text-nex-muted text-center py-6 bg-nex-card/40 rounded-xl border border-nex-border/50">
                No images shared yet
              </p>
            ) : (
              <div className="grid grid-cols-3 gap-1.5">
                {images.map((img) => (
                  <button
                    key={img.messageId}
                    onClick={() => onImageClick(img.url, img.originalName)}
                    className="aspect-square rounded-lg overflow-hidden border border-nex-border hover:border-nex-indigo transition-colors"
                  >
                    <img
                      src={resolveAssetUrl(img.url)}
                      alt={img.originalName}
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )
          ) : files.length === 0 ? (
            <p className="text-xs text-nex-muted text-center py-6 bg-nex-card/40 rounded-xl border border-nex-border/50">
              No files shared yet
            </p>
          ) : (
            <div className="space-y-1.5">
              {files.map((file) => (
                <a
                  key={file.messageId}
                  href={resolveAssetUrl(file.url)}
                  download={file.originalName}
                  className="flex items-center gap-2.5 p-2.5 rounded-xl bg-nex-card border border-nex-border hover:border-nex-indigo transition-colors"
                >
                  <FileText className="h-4 w-4 text-nex-indigo shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-nex-text truncate">{file.originalName}</p>
                    <p className="text-[10px] text-nex-muted">{formatFileSize(file.size)}</p>
                  </div>
                  <Download className="h-3.5 w-3.5 text-nex-muted shrink-0" />
                </a>
              ))}
            </div>
          )}
        </div>

        {/* Leave group action */}
        {isGroup && (
          <button
            onClick={() => setConfirmLeave(true)}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-medium text-nex-error bg-nex-error/10 border border-nex-error/30 hover:bg-nex-error/20 transition-colors"
          >
            <LogOut className="h-4 w-4" />
            Leave Group
          </button>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(memberToRemove)}
        title="Remove Member"
        description={`Are you sure you want to remove ${memberToRemove?.name} from "${conversation.name}"?`}
        confirmLabel="Remove"
        loading={actionBusy}
        onConfirm={handleRemoveMember}
        onCancel={() => setMemberToRemove(null)}
      />

      <ConfirmDialog
        open={confirmLeave}
        title="Leave Group"
        description={`Are you sure you want to leave "${conversation.name}"? You will need an admin to add you back.`}
        confirmLabel="Leave Group"
        loading={actionBusy}
        onConfirm={handleLeaveGroup}
        onCancel={() => setConfirmLeave(false)}
      />
    </aside>
  );
};
