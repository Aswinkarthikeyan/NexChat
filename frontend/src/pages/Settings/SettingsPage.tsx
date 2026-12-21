import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, ArrowLeft, Database, LogOut, RefreshCw, Server, Shield, Wifi } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { systemService } from '../../services/endpoints';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { Logo } from '../../components/common/Logo';

interface HealthPayload {
  status: string;
  redisMode?: string;
  services?: Record<string, { status: string; db?: string; redisMode?: string }>;
}

export const SettingsPage: React.FC = () => {
  const { user, logout } = useAuth();
  const { status: socketStatus, onlineUserIds } = useSocket();
  const [health, setHealth] = useState<HealthPayload | null>(null);
  const [loadingHealth, setLoadingHealth] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);

  const loadHealth = async () => {
    setLoadingHealth(true);
    try {
      const data = await systemService.getHealth();
      setHealth(data);
    } catch {
      setHealth(null);
    } finally {
      setLoadingHealth(false);
    }
  };

  useEffect(() => {
    loadHealth();
  }, []);

  return (
    <div className="min-h-screen bg-nex-bg flex flex-col">
      <header className="h-16 px-4 sm:px-8 bg-nex-secondary border-b border-nex-border flex items-center justify-between">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm text-nex-muted hover:text-nex-text transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to chats
        </Link>
        <Logo compact />
      </header>

      <main className="flex-1 flex items-start justify-center p-6 sm:p-10">
        <div className="w-full max-w-2xl space-y-5">
          <div>
            <h1 className="text-xl font-bold text-nex-text">Settings & System Status</h1>
            <p className="text-sm text-nex-muted mt-1">
              Inspect your session, live WebSocket connection, and microservices health
            </p>
          </div>

          {/* Connection status */}
          <div className="rounded-2xl bg-nex-card border border-nex-border p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Wifi className="h-5 w-5 text-nex-indigo" />
                <h2 className="text-sm font-semibold text-nex-text">Real-Time Connection</h2>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
                  socketStatus === 'connected'
                    ? 'bg-nex-online/15 text-nex-online'
                    : 'bg-nex-warning/15 text-nex-warning'
                }`}
              >
                {socketStatus}
              </span>
            </div>

            <div className="grid sm:grid-cols-2 gap-3 text-sm">
              <div className="p-3 rounded-xl bg-nex-secondary border border-nex-border">
                <p className="text-xs text-nex-muted">Presence Engine</p>
                <p className="font-medium text-nex-text mt-0.5">
                  {health?.redisMode === 'redis'
                    ? 'Redis (Distributed Adapter)'
                    : health?.redisMode === 'memory-fallback'
                    ? 'In-Memory Dev Fallback'
                    : 'Checking...'}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-nex-secondary border border-nex-border">
                <p className="text-xs text-nex-muted">Online Users Now</p>
                <p className="font-medium text-nex-text mt-0.5">{onlineUserIds.size}</p>
              </div>
            </div>
          </div>

          {/* Microservices Health */}
          <div className="rounded-2xl bg-nex-card border border-nex-border p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Server className="h-5 w-5 text-nex-violet" />
                <h2 className="text-sm font-semibold text-nex-text">Microservices Status</h2>
              </div>
              <button
                onClick={loadHealth}
                disabled={loadingHealth}
                className="inline-flex items-center gap-1.5 text-xs text-nex-muted hover:text-nex-text"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingHealth ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>

            <div className="space-y-2">
              {health?.services ? (
                Object.entries(health.services).map(([name, info]) => (
                  <div
                    key={name}
                    className="flex items-center justify-between p-3 rounded-xl bg-nex-secondary border border-nex-border text-sm"
                  >
                    <div className="flex items-center gap-2.5">
                      <Activity className="h-4 w-4 text-nex-muted" />
                      <span className="font-medium text-nex-text capitalize">
                        {name.replace('Service', ' Service')}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-xs">
                      {info.db && (
                        <span className="inline-flex items-center gap-1 text-nex-muted">
                          <Database className="h-3 w-3" />
                          {info.db}
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded-full font-medium ${
                          info.status === 'ok'
                            ? 'bg-nex-online/15 text-nex-online'
                            : 'bg-nex-error/15 text-nex-error'
                        }`}
                      >
                        {info.status}
                      </span>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-xs text-nex-muted py-2">
                  {loadingHealth ? 'Checking services...' : 'Health data unavailable.'}
                </p>
              )}
            </div>
          </div>

          {/* Account & Security */}
          <div className="rounded-2xl bg-nex-card border border-nex-border p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <Shield className="h-5 w-5 text-nex-online" />
              <h2 className="text-sm font-semibold text-nex-text">Account & Security</h2>
            </div>
            <p className="text-xs text-nex-muted leading-relaxed">
              Signed in as <span className="text-nex-text font-medium">{user?.email}</span> using
              an HTTP-only signed JWT session cookie. All API requests and Socket.IO room joins are
              independently validated and authorized on the backend.
            </p>
            <div className="flex items-center gap-3 pt-1">
              <Link
                to="/profile"
                className="px-4 py-2 rounded-xl text-sm font-medium bg-nex-secondary border border-nex-border text-nex-text hover:bg-nex-hover"
              >
                Edit Profile
              </Link>
              <button
                onClick={() => setConfirmLogout(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium text-nex-error bg-nex-error/10 border border-nex-error/30 hover:bg-nex-error/20"
              >
                <LogOut className="h-4 w-4" />
                Log Out
              </button>
            </div>
          </div>
        </div>
      </main>

      <ConfirmDialog
        open={confirmLogout}
        title="Log out of NEXCHAT?"
        description="You will be signed out of this session."
        confirmLabel="Log Out"
        onConfirm={async () => {
          setConfirmLogout(false);
          await logout();
        }}
        onCancel={() => setConfirmLogout(false)}
      />
    </div>
  );
};
