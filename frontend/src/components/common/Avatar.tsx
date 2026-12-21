import React, { useState } from 'react';
import { Users } from 'lucide-react';
import { getInitials, resolveAssetUrl } from '../../utils/format';

interface AvatarProps {
  name: string;
  src?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  online?: boolean;
  showStatus?: boolean;
  isGroup?: boolean;
  className?: string;
}

const sizeClasses: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'h-7 w-7 text-[10px]',
  sm: 'h-9 w-9 text-xs',
  md: 'h-11 w-11 text-sm',
  lg: 'h-14 w-14 text-base',
  xl: 'h-20 w-20 text-xl',
};

const dotClasses: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'h-2 w-2 border',
  sm: 'h-2.5 w-2.5 border-2',
  md: 'h-3 w-3 border-2',
  lg: 'h-3.5 w-3.5 border-2',
  xl: 'h-4 w-4 border-2',
};

const palette = [
  'from-indigo-500 to-violet-600',
  'from-blue-500 to-indigo-600',
  'from-violet-500 to-fuchsia-600',
  'from-emerald-500 to-teal-600',
  'from-cyan-500 to-blue-600',
  'from-amber-500 to-orange-600',
];

const pickGradient = (name: string) => {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash + name.charCodeAt(i)) % palette.length;
  return palette[hash];
};

export const Avatar: React.FC<AvatarProps> = ({
  name,
  src,
  size = 'md',
  online = false,
  showStatus = false,
  isGroup = false,
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const url = resolveAssetUrl(src);

  return (
    <div className={`relative inline-flex shrink-0 ${className}`}>
      {url && !imgFailed ? (
        <img
          src={url}
          alt={name}
          onError={() => setImgFailed(true)}
          className={`${sizeClasses[size]} rounded-full object-cover ring-1 ring-nex-border`}
        />
      ) : (
        <div
          className={`${sizeClasses[size]} rounded-full bg-gradient-to-br ${pickGradient(
            name || 'U'
          )} flex items-center justify-center font-semibold text-white ring-1 ring-white/10`}
        >
          {isGroup && !name ? <Users className="h-4 w-4" /> : getInitials(name)}
        </div>
      )}
      {showStatus && (
        <span
          className={`absolute bottom-0 right-0 rounded-full border-nex-secondary ${dotClasses[size]} ${
            online ? 'bg-nex-online' : 'bg-slate-500'
          }`}
          title={online ? 'Online' : 'Offline'}
        />
      )}
    </div>
  );
};
