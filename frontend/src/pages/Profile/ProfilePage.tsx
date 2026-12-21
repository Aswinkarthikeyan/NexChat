import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Camera, Loader2, Mail, Save, User as UserIcon } from 'lucide-react';
import { profileSchema, type ProfileFormValues } from '../../schemas';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { useToast } from '../../context/ToastContext';
import { userService } from '../../services/endpoints';
import { extractApiError } from '../../services/api';
import { IMAGE_UPLOAD_ACCEPT } from '../../utils/format';
import { Avatar } from '../../components/common/Avatar';
import { Logo } from '../../components/common/Logo';

export const ProfilePage: React.FC = () => {
  const { user, setUser } = useAuth();
  const { status } = useSocket();
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    values: {
      name: user?.name || '',
      bio: user?.bio || '',
    },
  });

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Profile photo must be 5 MB or smaller.');
      return;
    }
    setUploadingAvatar(true);
    try {
      const res = await userService.uploadAvatar(file);
      setUser(res.user);
      toast.success('Profile photo updated.');
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to upload profile photo.'));
    } finally {
      setUploadingAvatar(false);
      e.target.value = '';
    }
  };

  const onSubmit = async (values: ProfileFormValues) => {
    try {
      const updated = await userService.updateProfile(values);
      setUser(updated);
      toast.success('Profile updated successfully.');
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to update profile.'));
    }
  };

  return (
    <div className="min-h-screen bg-nex-bg flex flex-col">
      <header className="h-16 px-4 sm:px-8 bg-nex-secondary border-b border-nex-border flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm text-nex-muted hover:text-nex-text transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to chats
          </Link>
        </div>
        <Logo compact />
      </header>

      <main className="flex-1 flex items-start justify-center p-6 sm:p-10">
        <div className="w-full max-w-xl rounded-2xl bg-nex-card border border-nex-border shadow-card p-6 sm:p-8 space-y-6">
          <div>
            <h1 className="text-xl font-bold text-nex-text">Your Profile</h1>
            <p className="text-sm text-nex-muted mt-1">
              Manage how teammates see you across NEXCHAT
            </p>
          </div>

          <div className="flex items-center gap-5 pb-6 border-b border-nex-border">
            <div className="relative">
              <Avatar
                name={user?.name || 'User'}
                src={user?.profileImage}
                size="xl"
                showStatus
                online={status === 'connected'}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={uploadingAvatar}
                className="absolute -bottom-1 -right-1 h-8 w-8 rounded-full nex-gradient text-white flex items-center justify-center shadow-glow hover:opacity-95 disabled:opacity-60"
                title="Change profile photo"
              >
                {uploadingAvatar ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Camera className="h-4 w-4" />
                )}
              </button>
              <input
                ref={fileRef}
                type="file"
                accept={IMAGE_UPLOAD_ACCEPT}
                onChange={handleAvatarUpload}
                className="hidden"
              />
            </div>

            <div className="min-w-0">
              <h2 className="text-lg font-semibold text-nex-text truncate">{user?.name}</h2>
              <p className="text-sm text-nex-muted truncate">{user?.email}</p>
              <span className="inline-flex items-center gap-1.5 mt-2 px-2.5 py-0.5 rounded-full text-xs font-medium bg-nex-online/15 text-nex-online">
                <span className="h-1.5 w-1.5 rounded-full bg-nex-online" />
                {status === 'connected' ? 'Online' : 'Reconnecting'}
              </span>
            </div>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-nex-muted mb-1.5">Full Name</label>
              <div className="relative">
                <UserIcon className="h-4 w-4 text-nex-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  {...register('name')}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-nex-secondary border border-nex-border text-sm text-nex-text focus:outline-none focus:border-nex-indigo"
                />
              </div>
              {errors.name && <p className="text-xs text-nex-error mt-1">{errors.name.message}</p>}
            </div>

            <div>
              <label className="block text-xs font-medium text-nex-muted mb-1.5">
                Email Address (read-only)
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-nex-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  value={user?.email || ''}
                  disabled
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-nex-bg/60 border border-nex-border text-sm text-nex-muted cursor-not-allowed"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-nex-muted mb-1.5">Bio / Status</label>
              <textarea
                {...register('bio')}
                rows={3}
                className="w-full px-3.5 py-2.5 rounded-xl bg-nex-secondary border border-nex-border text-sm text-nex-text focus:outline-none focus:border-nex-indigo resize-none"
                placeholder="Tell teammates a little about yourself..."
              />
              {errors.bio && <p className="text-xs text-nex-error mt-1">{errors.bio.message}</p>}
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={isSubmitting || !isDirty}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white nex-gradient shadow-glow hover:opacity-95 disabled:opacity-50"
              >
                {isSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Save Changes
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
};
