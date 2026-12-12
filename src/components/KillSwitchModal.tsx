// src/components/KillSwitchModal.tsx
import React, { useState, useEffect } from 'react';
import { AlertOctagon, Power } from 'lucide-react';
import { killSwitch } from '../utils/killSwitch';
import { haptic } from '../utils/hapticFeedback';
import { auth } from '../firebase';

interface KillSwitchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function KillSwitchModal({ isOpen, onClose }: KillSwitchModalProps) {
  const [isEngaged, setIsEngaged] = useState(killSwitch.isEngaged());
  const [reason, setReason] = useState(killSwitch.getReason());
  const [customReason, setCustomReason] = useState('Manual operator halt due to market risk');
  const [isSignedIn, setIsSignedIn] = useState(Boolean(auth.currentUser));

  useEffect(() => {
    setIsSignedIn(Boolean(auth.currentUser));
    if (auth.currentUser) {
      void killSwitch.syncFromServer();
    }
    return killSwitch.subscribe((active, r) => {
      setIsEngaged(active);
      setReason(r || '');
    });
  }, [isOpen]);

  if (!isOpen) return null;

  const handleToggle = () => {
    if (isEngaged) {
      killSwitch.disengage();
      haptic.playTerminalBlip('success');
    } else {
      killSwitch.engage(customReason);
      haptic.playTerminalBlip('fail');
    }
  };

  return (
    <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-50 flex items-center justify-center p-4 font-mono">
      <div className={`max-w-xl w-full border ${isEngaged ? 'border-red-600 bg-[#140808]' : 'border-[#333] bg-[#121212]'} p-6 shadow-2xl transition-colors`}>
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#262626] pb-3 mb-4">
          <div className="flex items-center space-x-2.5">
            <AlertOctagon className={`w-6 h-6 ${isEngaged ? 'text-red-500 animate-pulse' : 'text-gray-400'}`} />
            <div>
              <h3 className="font-bold text-white text-sm uppercase tracking-wider">
                Emergency Kill Switch (Server + Firestore Enforced)
              </h3>
              <p className="text-[11px] text-gray-400 font-sans">
                Immediately halts outbound Bitget V2 orders locally and persists to Firestore risk controls for server enforcement.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-gray-400 hover:text-white cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Current Status Panel */}
        <div className={`p-4 border mb-4 ${isEngaged ? 'bg-red-950/80 border-red-500 text-red-300' : 'bg-black border-[#262626] text-gray-300'}`}>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs uppercase tracking-wider font-bold">Execution Status:</span>
            <span className={`px-2.5 py-0.5 text-xs font-bold uppercase tracking-widest border ${
              isEngaged
                ? 'bg-red-600 text-white border-red-400 animate-pulse'
                : 'bg-[#00FF41]/10 text-[#00FF41] border-[#00FF41]/50'
            }`}>
              {isEngaged ? 'TRADING HALTED (KILL SWITCH ACTIVE)' : 'EXECUTION PERMITTED'}
            </span>
          </div>

          <p className="text-xs font-sans leading-relaxed">
            {isEngaged
              ? `All outbound order execution routes are locked down. No orders will be signed or transmitted by client or server. Reason: "${reason}"`
              : 'Outbound order execution is permitted when all hard gates, drawdown limits, and idempotency checks pass.'}
          </p>
        </div>

        {!isEngaged && (
          <div className="mb-4">
            <label className="block text-[10px] text-gray-400 uppercase mb-1">
              Reason for Emergency Halt (Firestore Audit Log)
            </label>
            <input
              type="text"
              value={customReason}
              onChange={(e) => setCustomReason(e.target.value)}
              placeholder="e.g. Extreme slippage observed, Exchange API latency spike..."
              className="w-full p-2 bg-black border border-[#333] text-xs text-white focus:outline-none focus:border-red-500"
            />
          </div>
        )}

        {/* Control Button */}
        <div className="flex items-center justify-between pt-2 border-t border-[#262626] gap-2">
          <span className="text-[11px] text-gray-500 font-sans">
            {isSignedIn
              ? 'Synced to Firestore users/{uid}/risk_controls/state'
              : 'Local guard active — sign in with Google to sync server-side halt'}
          </span>

          <div className="flex items-center space-x-2 shrink-0">
            <button
              onClick={handleToggle}
              className={`px-5 py-2.5 font-bold text-xs flex items-center space-x-2 transition-all cursor-pointer ${
                isEngaged
                  ? 'bg-[#00FF41] hover:bg-[#00e038] text-black shadow-[0_0_15px_rgba(0,255,65,0.3)]'
                  : 'bg-red-600 hover:bg-red-700 text-white shadow-[0_0_15px_rgba(220,38,38,0.4)]'
              }`}
            >
              <Power className="w-4 h-4" />
              <span>{isEngaged ? 'DISENGAGE & RESTORE TRADING' : 'ENGAGE EMERGENCY HALT'}</span>
            </button>
            <button
              onClick={onClose}
              className="px-3 py-2 bg-[#222] hover:bg-[#2A2A2A] text-gray-300 text-xs border border-[#333] cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
