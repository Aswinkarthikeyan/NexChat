import React from 'react';
import { Download, X } from 'lucide-react';
import { resolveAssetUrl } from '../../utils/format';

interface ImageLightboxProps {
  src: string | null;
  title?: string;
  onClose: () => void;
}

export const ImageLightbox: React.FC<ImageLightboxProps> = ({ src, title, onClose }) => {
  if (!src) return null;
  const fullUrl = resolveAssetUrl(src);

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/85 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="relative max-w-4xl max-h-[90vh] flex flex-col items-center"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-full flex items-center justify-between gap-4 mb-3">
          <span className="text-sm text-nex-text truncate">{title || 'Shared image'}</span>
          <div className="flex items-center gap-2">
            <a
              href={fullUrl}
              download={title || 'image'}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-nex-card border border-nex-border text-xs text-nex-text hover:bg-nex-hover"
            >
              <Download className="h-3.5 w-3.5" />
              Download
            </a>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg bg-nex-card border border-nex-border text-nex-muted hover:text-white"
              aria-label="Close preview"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <img
          src={fullUrl}
          alt={title || 'Preview'}
          className="max-h-[80vh] max-w-full rounded-xl object-contain border border-nex-border shadow-card"
        />
      </div>
    </div>
  );
};
