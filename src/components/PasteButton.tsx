import React, { useState, useRef } from 'react';
import { Clipboard, Check, AlertCircle, CornerDownLeft, X } from 'lucide-react';
import { haptic } from '../utils/hapticFeedback';

interface PasteButtonProps {
  onPaste: (text: string) => void;
  label?: string;
  className?: string;
  tooltip?: string;
  size?: 'sm' | 'md';
}

/**
 * Enterprise Clipboard Paste Button
 * Securely reads plaintext from clipboard, trims whitespace and control characters,
 * provides positive visual and haptic feedback, and provides an instant fallback
 * paste dialog if the browser/iframe denies direct clipboard read access.
 */
export const PasteButton: React.FC<PasteButtonProps> = ({
  onPaste,
  label = 'Paste',
  className = '',
  tooltip = 'Paste from clipboard',
  size = 'sm'
}) => {
  const [status, setStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [showFallbackModal, setShowFallbackModal] = useState<boolean>(false);
  const [fallbackInput, setFallbackInput] = useState<string>('');
  const fallbackInputRef = useRef<HTMLInputElement>(null);

  const sanitizeAndEmit = (rawText: string) => {
    if (!rawText || rawText.trim() === '') {
      setStatus('error');
      haptic.playTerminalBlip('error');
      setTimeout(() => setStatus('idle'), 1800);
      return false;
    }

    // Sanitize pasted text: strip wrapping quotes, carriage returns, zero-width chars
    const sanitized = rawText
      .replace(/^["'`]|["'`]$/g, '')
      .replace(/[\u200B-\u200D\uFEFF\u00A0\r\n\t]/g, '')
      .trim();

    onPaste(sanitized);
    setStatus('success');
    haptic.playTerminalBlip('success');
    setTimeout(() => setStatus('idle'), 2000);
    return true;
  };

  const handlePaste = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    // 1. Try standard async Clipboard API
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.readText) {
      try {
        const text = await navigator.clipboard.readText();
        if (text && text.trim().length > 0) {
          sanitizeAndEmit(text);
          return;
        }
      } catch (err: any) {
        console.warn('Direct clipboard read blocked by iframe security policy, opening fallback paste modal:', err);
      }
    }

    // 2. If blocked or empty, open the interactive fallback paste prompt
    setFallbackInput('');
    setShowFallbackModal(true);
    setTimeout(() => {
      fallbackInputRef.current?.focus();
    }, 50);
  };

  const handleConfirmFallback = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (sanitizeAndEmit(fallbackInput)) {
      setShowFallbackModal(false);
      setFallbackInput('');
    }
  };

  const isSmall = size === 'sm';

  return (
    <>
      <button
        type="button"
        onClick={handlePaste}
        title={tooltip}
        className={`font-mono font-bold uppercase transition-all flex items-center gap-1 cursor-pointer select-none shrink-0 ${
          status === 'success'
            ? 'bg-[#00FF41]/20 text-[#00FF41] border border-[#00FF41]/60 shadow-[0_0_10px_rgba(0,255,65,0.2)]'
            : status === 'error'
            ? 'bg-red-500/20 text-red-400 border border-red-500/60'
            : 'bg-[#181818] hover:bg-[#252525] text-gray-300 hover:text-white border border-[#333] hover:border-[#D4AF37]'
        } ${
          isSmall ? 'px-2 py-0.5 text-[10px]' : 'px-3 py-1.5 text-xs'
        } ${className}`}
      >
        {status === 'success' ? (
          <>
            <Check className={isSmall ? "w-3 h-3 text-[#00FF41]" : "w-3.5 h-3.5 text-[#00FF41]"} />
            <span>Pasted ✓</span>
          </>
        ) : status === 'error' ? (
          <>
            <AlertCircle className={isSmall ? "w-3 h-3 text-red-400" : "w-3.5 h-3.5 text-red-400"} />
            <span>Empty</span>
          </>
        ) : (
          <>
            <Clipboard className={isSmall ? "w-3 h-3 text-gray-400 group-hover:text-white" : "w-3.5 h-3.5 text-gray-400"} />
            <span>{label}</span>
          </>
        )}
      </button>

      {/* Fallback Paste Modal for strict iframe environments */}
      {showFallbackModal && (
        <div 
          className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={(e) => {
            e.stopPropagation();
            setShowFallbackModal(false);
          }}
        >
          <div 
            className="bg-[#121212] border-2 border-[#D4AF37] w-full max-w-md p-4 shadow-2xl space-y-3 font-mono text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#262626] pb-2">
              <div className="flex items-center space-x-2 text-[#D4AF37]">
                <Clipboard className="w-4 h-4" />
                <span className="font-bold text-white uppercase tracking-tight">Paste Buffer from Clipboard</span>
              </div>
              <button
                type="button"
                onClick={() => setShowFallbackModal(false)}
                className="text-gray-400 hover:text-white p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-[11px] text-gray-400">
              Press <kbd className="px-1.5 py-0.5 bg-[#222] border border-[#444] text-white rounded">Ctrl+V</kbd> or <kbd className="px-1.5 py-0.5 bg-[#222] border border-[#444] text-white rounded">⌘+V</kbd> below to insert into the input field:
            </p>

            <form onSubmit={handleConfirmFallback} className="space-y-3">
              <div className="relative">
                <input
                  ref={fallbackInputRef}
                  type="text"
                  value={fallbackInput}
                  onChange={(e) => setFallbackInput(e.target.value)}
                  placeholder="Paste value here..."
                  className="w-full px-3 py-2 bg-black border border-[#444] text-white font-mono text-xs focus:outline-none focus:border-[#00FF41]"
                  autoFocus
                />
              </div>

              <div className="flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowFallbackModal(false)}
                  className="px-3 py-1.5 bg-[#1F1F1F] text-gray-300 hover:text-white border border-[#333] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!fallbackInput.trim()}
                  className="px-4 py-1.5 bg-[#00FF41] hover:bg-[#00e038] text-black font-bold flex items-center space-x-1.5 disabled:opacity-40 cursor-pointer shadow-sm"
                >
                  <CornerDownLeft className="w-3.5 h-3.5" />
                  <span>Insert Text</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
