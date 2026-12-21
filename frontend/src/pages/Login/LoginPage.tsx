import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, Loader2, Lock, Mail, ShieldCheck, Sparkles, Zap } from 'lucide-react';
import { loginSchema, type LoginFormValues } from '../../schemas';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { extractApiError } from '../../services/api';
import { Logo } from '../../components/common/Logo';

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      const user = await login(values.email, values.password);
      toast.success(`Welcome back, ${user.name}!`);
      navigate('/');
    } catch (err) {
      setServerError(extractApiError(err, 'Invalid email or password.'));
    }
  };

  return (
    <div className="min-h-screen bg-nex-bg flex">
      {/* Brand showcase panel (desktop) */}
      <div className="hidden lg:flex lg:w-1/2 relative overflow-hidden bg-nex-secondary border-r border-nex-border flex-col justify-between p-12">
        <div className="absolute -top-24 -left-24 h-96 w-96 rounded-full bg-nex-indigo/20 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -right-24 h-96 w-96 rounded-full bg-nex-violet/20 blur-3xl pointer-events-none" />

        <div className="relative z-10">
          <Logo showTagline />
        </div>

        <div className="relative z-10 max-w-md space-y-6">
          <h1 className="text-4xl font-extrabold tracking-tight leading-tight text-nex-text">
            Real-time messaging built for{' '}
            <span className="nex-gradient-text">modern teams.</span>
          </h1>
          <p className="text-nex-muted leading-relaxed">
            Experience sub-second message delivery, Redis-powered presence tracking, rich file
            sharing, and seamless group collaboration — all backed by a scalable microservices
            architecture.
          </p>

          <div className="space-y-3 pt-2">
            {[
              { icon: Zap, title: 'Instant Socket.IO Delivery', desc: 'Typing indicators, live presence, delivery & read receipts.' },
              { icon: ShieldCheck, title: 'Zero-Trust Security', desc: 'HTTP-only JWT cookies, Zod validation & strict room auth.' },
              { icon: Sparkles, title: 'Microservices & Redis', desc: 'Horizontally scalable API Gateway with Redis Adapter.' },
            ].map((item) => (
              <div
                key={item.title}
                className="flex items-start gap-3.5 p-3.5 rounded-2xl bg-nex-card/70 border border-nex-border/80"
              >
                <div className="h-9 w-9 rounded-xl nex-gradient flex items-center justify-center shrink-0">
                  <item.icon className="h-4.5 w-4.5 text-white" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-nex-text">{item.title}</p>
                  <p className="text-xs text-nex-muted mt-0.5">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <p className="relative z-10 text-xs text-nex-muted">
          NEXCHAT · Connect. Communicate. Collaborate.
        </p>
      </div>

      {/* Form panel */}
      <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          <div className="lg:hidden mb-8 flex justify-center">
            <Logo showTagline />
          </div>

          <div className="rounded-2xl bg-nex-card border border-nex-border shadow-card p-7 sm:p-8">
            <div className="mb-6">
              <h2 className="text-2xl font-bold text-nex-text">Welcome back</h2>
              <p className="text-sm text-nex-muted mt-1">
                Sign in to your NEXCHAT workspace
              </p>
            </div>

            {serverError && (
              <div className="mb-5 p-3.5 rounded-xl bg-nex-error/10 border border-nex-error/40 text-sm text-nex-error">
                {serverError}
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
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
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-nex-secondary border border-nex-border text-sm text-nex-text placeholder:text-nex-muted/60 focus:outline-none focus:border-nex-indigo focus:ring-1 focus:ring-nex-indigo/40 transition-colors"
                  />
                </div>
                {errors.email && (
                  <p className="text-xs text-nex-error mt-1.5">{errors.email.message}</p>
                )}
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
                    autoComplete="current-password"
                    {...register('password')}
                    placeholder="Enter your password"
                    className="w-full pl-10 pr-11 py-2.5 rounded-xl bg-nex-secondary border border-nex-border text-sm text-nex-text placeholder:text-nex-muted/60 focus:outline-none focus:border-nex-indigo focus:ring-1 focus:ring-nex-indigo/40 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-nex-muted hover:text-nex-text transition-colors"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {errors.password && (
                  <p className="text-xs text-nex-error mt-1.5">{errors.password.message}</p>
                )}
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full mt-2 py-2.5 px-4 rounded-xl text-sm font-semibold text-white nex-gradient shadow-glow hover:opacity-95 transition-opacity inline-flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {isSubmitting ? 'Signing in...' : 'Sign In'}
              </button>
            </form>

            <p className="text-sm text-nex-muted text-center mt-6">
              Don&apos;t have an account?{' '}
              <Link
                to="/register"
                className="font-semibold text-nex-indigo hover:text-nex-violet transition-colors"
              >
                Create account
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
