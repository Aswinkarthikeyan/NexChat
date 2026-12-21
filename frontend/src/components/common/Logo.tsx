import React from 'react';
import { MessageSquareCode } from 'lucide-react';

interface LogoProps {
  compact?: boolean;
  showTagline?: boolean;
}

export const Logo: React.FC<LogoProps> = ({ compact = false, showTagline = false }) => {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div className="relative h-9 w-9 rounded-xl nex-gradient flex items-center justify-center shadow-glow shrink-0">
        <MessageSquareCode className="h-5 w-5 text-white" />
      </div>
      {!compact && (
        <div className="min-w-0">
          <div className="text-lg font-bold tracking-tight leading-none text-nex-text">
            NEX<span className="nex-gradient-text">CHAT</span>
          </div>
          {showTagline && (
            <p className="text-[11px] text-nex-muted mt-0.5 truncate">
              Connect. Communicate. Collaborate.
            </p>
          )}
        </div>
      )}
    </div>
  );
};
