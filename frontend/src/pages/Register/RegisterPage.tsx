import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Camera,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User as UserIcon,
} from 'lucide-react';
import { registerSchema, type RegisterFormValues } from '../../schemas';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { extractApiError } from '../../services/api';
import { IMAGE_UPLOAD_ACCEPT } from '../../utils/format';
import { Logo } from '../../components/common/Logo';

export const RegisterPage: React.FC = () => {
  const { register: registerUser } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [showPassword, setShowPassword] = useState(false);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string>('');
  const [serverError, setServerError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
  });

  const passwordVal = watch('password') || '';
  const rules = [
    { label: '8+ chars', ok: passwordVal.length >= 8 },
    { label: 'Uppercase', ok: /[A-Z]/.test(passwordVal) },
    { label: 'Lowercase', ok: /[a-z]/.test(passwordVal) },
    { label: 'Number', ok: /[0-9]/.test(passwordVal) },
    { label: 'Symbol', ok: /[^A-Za-z0-9]/.test(passwordVal) },
  ];

  useEffect(() => {
    return () => {
      if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    };
  }, [avatarPreview]);

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Profile image must be 5 MB or smaller.');
      return;
    }
    if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError(null);
    try {
      let payload: FormData | { name: string; email: string; password: string };
      if (avatarFile) {
        const fd = new FormData();
        fd.append('name', values.name);
        fd.append('email', values.email);
        fd.append('password', values.password);
        fd.append('profileImage', avatarFile);
        payload = fd;
      } else {
        payload = {
          name: values.name,
          email: values.email,
          password: values.password,
        };
      }
      const user = await registerUser(payload);
      toast.success(`Welcome to NEXCHAT, ${user.name}!`);
      navigate('/');
    } catch (err) {
      setServerError(extractApiError(err, 'Registration failed. Please try again.'));
    }
  };

  return (
    <div className="min-h-screen bg-nex-bg flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-md">
        <div className="mb-7 flex justify-center">
          <Logo showTagline />
        </div>

        <div className="rounded-2xl bg-nex-card border border-nex-border shadow-card p-7 sm:p-8">
          <div className="mb-5">
            <h2 className="text-2xl font-bold text-nex-text">Create your account</h2>
            <p className="text-sm text-nex-muted mt-1">
              Join NEXCHAT and collaborate in real time
            </p>
          </div>

          {serverError && (
            <div className="mb-5 p-3.5 rounded-xl bg-nex-error/10 border border-nex-error/40 text-sm text-nex-error">
              {serverError}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            {/* Optional avatar picker */}
            <div className="flex items-center gap-4 pb-1">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="relative h-16 w-16 rounded-full bg-nex-secondary border border-dashed border-nex-border hover:border-nex-indigo flex items-center justify-center overflow-hidden transition-colors shrink-0"
                title="Upload profile photo"
              >
                {avatarPreview ? (
                  <img src={avatarPreview} alt="Avatar preview" className="h-full w-full object-cover" />
                ) : (
                  <Camera className="h-6 w-6 text-nex-muted" />
                )}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept={IMAGE_UPLOAD_ACCEPT}
                onChange={handleAvatarChange}
                className="hidden"
              />
              <div>
                <p className="text-sm font-medium text-nex-text">Profile photo (optional)</p>
                <p className="text-xs text-nex-muted mt-0.5">JPEG, PNG, or WEBP up to 5 MB</p>
              </div>
            </div>

            <div>
              <label htmlFor="name" className="block text-xs font-medium text-nex-muted mb-1.5">
                Full Name
              </label>
              <div className="relative">
                <UserIcon className="h-4 w-4 text-nex-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="name"
                  type="text"
                  {...register('name')}
                  placeholder="Alex Rivera"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-nex-secondary border border-nex-border text-sm text-nex-text placeholder:text-nex-muted/60 focus:outline-none focus:border-nex-indigo focus:ring-1 focus:ring-nex-indigo/40"
                />
              </div>
              {errors.name && <p className="text-xs text-nex-error mt-1">{errors.name.message}</p>}
            </div>

            <div>
              <label htmlFor="email" className="block text-xs font-medium text-nex-muted mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-nex-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  {...register('email')}
                  placeholder="you@company.com"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-nex-secondary border border-nex-border text-sm text-nex-text placeholder:text-nex-muted/60 focus:outline-none focus:border-nex-indigo focus:ring-1 focus:ring-nex-indigo/40"
                />
              </div>
              {errors.email && <p className="text-xs text-nex-error mt-1">{errors.email.message}</p>}
            </div>

            <div>
              <label htmlFor="password" className="block text-xs font-medium text-nex-muted mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 text-nex-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  {...register('password')}
                  placeholder="Create a strong password"
                  className="w-full pl-10 pr-11 py-2.5 rounded-xl bg-nex-secondary border border-nex-border text-sm text-nex-text placeholder:text-nex-muted/60 focus:outline-none focus:border-nex-indigo focus:ring-1 focus:ring-nex-indigo/40"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-nex-muted hover:text-nex-text"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {rules.map((r) => (
                  <span
                    key={r.label}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border ${
                      r.ok
                        ? 'bg-nex-online/15 text-nex-online border-nex-online/30'
                        : 'bg-nex-secondary text-nex-muted border-nex-border'
                    }`}
                  >
                    {r.ok && <Check className="h-2.5 w-2.5" />}
                    {r.label}
                  </span>
                ))}
              </div>
              {errors.password && (
                <p className="text-xs text-nex-error mt-1">{errors.password.message}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="confirmPassword"
                className="block text-xs font-medium text-nex-muted mb-1.5"
              >
                Confirm Password
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 text-nex-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="confirmPassword"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  {...register('confirmPassword')}
                  placeholder="Re-enter your password"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-nex-secondary border border-nex-border text-sm text-nex-text placeholder:text-nex-muted/60 focus:outline-none focus:border-nex-indigo focus:ring-1 focus:ring-nex-indigo/40"
                />
              </div>
              {errors.confirmPassword && (
                <p className="text-xs text-nex-error mt-1">{errors.confirmPassword.message}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full mt-2 py-2.5 px-4 rounded-xl text-sm font-semibold text-white nex-gradient shadow-glow hover:opacity-95 transition-opacity inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {isSubmitting ? 'Creating account...' : 'Create Account'}
            </button>
          </form>

          <p className="text-sm text-nex-muted text-center mt-6">
            Already have an account?{' '}
            <Link
              to="/login"
              className="font-semibold text-nex-indigo hover:text-nex-violet transition-colors"
            >
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};
