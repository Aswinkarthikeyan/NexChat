import React, { useEffect, useRef, useState } from 'react';
import { FileText, Image as ImageIcon, Loader2, Paperclip, Send, Smile, X } from 'lucide-react';
import { ALLOWED_UPLOAD_ACCEPT, formatFileSize } from '../../utils/format';
import { useToast } from '../../context/ToastContext';

const QUICK_EMOJIS = ['👍', '❤️', '😂', '🎉', '🔥', '👏', '😊', '🙌', '🚀', '💯', '✅', '🙏'];

interface MessageComposerProps {
  disabled?: boolean;
  onSendMessage: (payload: { text: string; file?: File | null }) => Promise<void>;
  onTypingStart: () => void;
  onTypingStop: () => void;
}

export const MessageComposer: React.FC<MessageComposerProps> = ({
  disabled = false,
  onSendMessage,
  onTypingStart,
  onTypingStop,
}) => {
  const [text, setText] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreviewUrl, setFilePreviewUrl] = useState<string>('');
  const [sending, setSending] = useState(false);
  const [showEmojis, setShowEmojis] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const typingTimerRef = useRef<number | null>(null);
  const isTypingRef = useRef(false);
  const toast = useToast();

  useEffect(() => {
    return () => {
      if (filePreviewUrl) URL.revokeObjectURL(filePreviewUrl);
      if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
      if (isTypingRef.current) onTypingStop();
    };
  }, [filePreviewUrl]);

  const stopTypingNow = () => {
    if (typingTimerRef.current) {
      window.clearTimeout(typingTimerRef.current);
      typingTimerRef.current = null;
    }
    if (isTypingRef.current) {
      isTypingRef.current = false;
      onTypingStop();
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setText(val);

    // Auto-resize textarea
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 128)}px`;
    }

    if (val.trim().length > 0) {
      if (!isTypingRef.current) {
        isTypingRef.current = true;
        onTypingStart();
      }
      if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
      typingTimerRef.current = window.setTimeout(() => {
        isTypingRef.current = false;
        onTypingStop();
      }, 2200);
    } else {
      stopTypingNow();
    }
  };

  const clearSelectedFile = () => {
    if (filePreviewUrl) URL.revokeObjectURL(filePreviewUrl);
    setSelectedFile(null);
    setFilePreviewUrl('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const maxBytes = 10 * 1024 * 1024;
    if (file.size > maxBytes) {
      toast.error('File exceeds the 10 MB maximum limit.');
      e.target.value = '';
      return;
    }

    clearSelectedFile();
    setSelectedFile(file);
    if (file.type.startsWith('image/')) {
      setFilePreviewUrl(URL.createObjectURL(file));
    }
  };

  const submit = async () => {
    const trimmed = text.trim();
    if ((!trimmed && !selectedFile) || sending || disabled) return;

    stopTypingNow();
    setShowEmojis(false);
    setSending(true);
    try {
      const fileToSend = selectedFile;
      setText('');
      clearSelectedFile();
      if (textareaRef.current) textareaRef.current.style.height = 'auto';
      await onSendMessage({ text: trimmed, file: fileToSend });
    } finally {
      setSending(false);
      textareaRef.current?.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };

  const isImage = selectedFile?.type.startsWith('image/');

  return (
    <div className="px-3 sm:px-5 py-3 bg-nex-secondary border-t border-nex-border shrink-0 relative">
      {/* Selected file preview chip */}
      {selectedFile && (
        <div className="mb-2.5 flex items-center gap-3 p-2.5 rounded-xl bg-nex-card border border-nex-border max-w-md">
          {isImage && filePreviewUrl ? (
            <img
              src={filePreviewUrl}
              alt="Upload preview"
              className="h-12 w-12 rounded-lg object-cover border border-nex-border shrink-0"
            />
          ) : (
            <div className="h-10 w-10 rounded-lg bg-nex-indigo/15 text-nex-indigo flex items-center justify-center shrink-0">
              {isImage ? <ImageIcon className="h-5 w-5" /> : <FileText className="h-5 w-5" />}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-nex-text truncate">{selectedFile.name}</p>
            <p className="text-[11px] text-nex-muted">{formatFileSize(selectedFile.size)}</p>
          </div>
          <button
            type="button"
            onClick={clearSelectedFile}
            className="p-1 rounded-lg text-nex-muted hover:text-nex-error hover:bg-nex-error/10 transition-colors"
            aria-label="Remove attachment"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Quick emoji picker */}
      {showEmojis && (
        <div className="absolute bottom-full left-3 sm:left-5 mb-2 p-2 rounded-2xl bg-nex-card border border-nex-border shadow-card flex flex-wrap gap-1 max-w-[240px] z-20">
          {QUICK_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => {
                setText((prev) => `${prev}${emoji}`);
                setShowEmojis(false);
                textareaRef.current?.focus();
              }}
              className="h-9 w-9 rounded-xl hover:bg-nex-hover text-lg flex items-center justify-center transition-colors"
            >
              {emoji}
            </button>
          ))}
        </div>
      )}

      <div className="flex items-end gap-2">
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={disabled || sending}
          title="Attach image or document"
          className="h-11 w-11 rounded-xl bg-nex-card border border-nex-border text-nex-muted hover:text-nex-text hover:bg-nex-hover flex items-center justify-center transition-colors shrink-0 disabled:opacity-50"
        >
          <Paperclip className="h-4.5 w-4.5" />
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept={ALLOWED_UPLOAD_ACCEPT}
          onChange={handleFilePick}
          className="hidden"
        />

        <div className="flex-1 flex items-end bg-nex-card border border-nex-border rounded-2xl px-3 py-1.5 focus-within:border-nex-indigo focus-within:ring-1 focus-within:ring-nex-indigo/40 transition-all">
          <button
            type="button"
            onClick={() => setShowEmojis((prev) => !prev)}
            className="p-1.5 mr-1 text-nex-muted hover:text-nex-text transition-colors shrink-0 mb-0.5"
            title="Emoji"
          >
            <Smile className="h-4.5 w-4.5" />
          </button>
          <textarea
            ref={textareaRef}
            rows={1}
            value={text}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            disabled={disabled}
            placeholder={
              selectedFile ? 'Add a caption (optional)...' : 'Type a message...'
            }
            className="flex-1 bg-transparent text-sm text-nex-text placeholder:text-nex-muted/70 focus:outline-none resize-none max-h-32 py-1.5 leading-relaxed"
          />
        </div>

        <button
          type="button"
          onClick={submit}
          disabled={disabled || sending || (!text.trim() && !selectedFile)}
          className="h-11 w-11 rounded-xl nex-gradient text-white flex items-center justify-center shadow-glow hover:opacity-95 transition-all shrink-0 disabled:opacity-40 disabled:shadow-none"
          aria-label="Send message"
        >
          {sending ? <Loader2 className="h-4.5 w-4.5 animate-spin" /> : <Send className="h-4.5 w-4.5" />}
        </button>
      </div>
    </div>
  );
};
