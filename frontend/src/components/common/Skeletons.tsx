import React from 'react';

export const ConversationListSkeleton: React.FC = () => (
  <div className="space-y-2 p-2">
    {Array.from({ length: 6 }).map((_, i) => (
      <div key={i} className="flex items-center gap-3 p-3 rounded-xl animate-pulse">
        <div className="h-11 w-11 rounded-full bg-nex-border/60 shrink-0" />
        <div className="flex-1 space-y-2 min-w-0">
          <div className="flex justify-between gap-4">
            <div className="h-3.5 w-28 bg-nex-border/60 rounded" />
            <div className="h-3 w-10 bg-nex-border/40 rounded" />
          </div>
          <div className="h-3 w-44 bg-nex-border/40 rounded" />
        </div>
      </div>
    ))}
  </div>
);

export const MessageListSkeleton: React.FC = () => (
  <div className="flex flex-col gap-4 p-6 animate-pulse">
    <div className="flex items-end gap-2 max-w-[65%]">
      <div className="h-7 w-7 rounded-full bg-nex-border/60 shrink-0" />
      <div className="h-12 w-56 rounded-2xl rounded-bl-sm bg-nex-card border border-nex-border/40" />
    </div>
    <div className="flex justify-end">
      <div className="h-10 w-48 rounded-2xl rounded-br-sm bg-nex-indigo/25" />
    </div>
    <div className="flex items-end gap-2 max-w-[65%]">
      <div className="h-7 w-7 rounded-full bg-nex-border/60 shrink-0" />
      <div className="h-16 w-72 rounded-2xl rounded-bl-sm bg-nex-card border border-nex-border/40" />
    </div>
    <div className="flex justify-end">
      <div className="h-14 w-64 rounded-2xl rounded-br-sm bg-nex-indigo/25" />
    </div>
  </div>
);

export const UserRowSkeleton: React.FC = () => (
  <div className="space-y-2">
    {Array.from({ length: 4 }).map((_, i) => (
      <div key={i} className="flex items-center gap-3 p-2.5 rounded-xl animate-pulse">
        <div className="h-10 w-10 rounded-full bg-nex-border/60" />
        <div className="flex-1 space-y-1.5">
          <div className="h-3.5 w-32 bg-nex-border/60 rounded" />
          <div className="h-3 w-44 bg-nex-border/40 rounded" />
        </div>
      </div>
    ))}
  </div>
);
