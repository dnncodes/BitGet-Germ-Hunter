import React, { useState, useEffect } from 'react';
import { 
  BellRing, 
  Volume2, 
  X, 
  TrendingUp, 
  TrendingDown, 
  ExternalLink,
  Zap,
  VolumeX
} from 'lucide-react';
import { priceAlertService, TriggeredAlertEvent } from '../utils/priceAlertService';
import { haptic } from '../utils/hapticFeedback';

export const PriceAlertBanner: React.FC = () => {
  const [events, setEvents] = useState<TriggeredAlertEvent[]>([]);
  const [soundOn, setSoundOn] = useState<boolean>(haptic.isSoundEnabled());

  useEffect(() => {
    const unsub = priceAlertService.subscribe(() => {
      setEvents(priceAlertService.getActiveTriggeredEvents());
    });
    setEvents(priceAlertService.getActiveTriggeredEvents());
    return unsub;
  }, []);

  if (events.length === 0) return null;

  const handleToggleSound = () => {
    const next = haptic.toggleSound();
    setSoundOn(next);
  };

  const handleDismiss = (alertId: string) => {
    priceAlertService.dismissNotification(alertId);
    haptic.playTerminalBlip('click');
  };

  const handleDismissAll = () => {
    priceAlertService.dismissAllNotifications();
    haptic.playTerminalBlip('click');
  };

  const scrollToGem = (ticker: string) => {
    const el = document.getElementById(`germ-card-${ticker.toLowerCase()}`) || document.getElementById(`card-${ticker.toUpperCase()}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      haptic.triggerVisualFlash(`card-${ticker.toUpperCase()}`, 'alert');
    }
  };

  return (
    <div className="fixed bottom-4 right-4 z-50 space-y-2 max-w-md w-full pointer-events-auto font-mono text-xs animate-in slide-in-from-bottom-5 duration-200">
      <div className="bg-black/95 border-2 border-[#D4AF37] p-3 shadow-2xl space-y-2.5 backdrop-blur-md">
        
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#333] pb-1.5">
          <div className="flex items-center space-x-2 text-[#D4AF37]">
            <BellRing className="w-4 h-4 animate-bounce" />
            <span className="font-bold text-white uppercase text-xs tracking-wider">
              {events.length} Price Alert{events.length > 1 ? 's' : ''} Triggered!
            </span>
          </div>

          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={handleToggleSound}
              className={`p-1 border text-[10px] transition-colors ${
                soundOn ? 'border-[#00FF41]/40 text-[#00FF41] bg-[#00FF41]/10' : 'border-gray-700 text-gray-500 bg-black'
              }`}
              title={soundOn ? 'Terminal Acoustic FX Enabled' : 'Terminal Audio Muted'}
            >
              {soundOn ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
            </button>

            <button
              type="button"
              onClick={handleDismissAll}
              className="text-[10px] text-gray-400 hover:text-white px-1.5 py-0.5 border border-[#333] hover:border-gray-500"
            >
              Dismiss All
            </button>
          </div>
        </div>

        {/* List of Triggered Notifications */}
        <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
          {events.map((ev) => {
            const isAbove = ev.alert.condition === 'ABOVE';
            return (
              <div 
                key={ev.alert.id}
                className="p-2 bg-[#121212] border border-[#00FF41]/60 flex items-center justify-between gap-2 shadow-[0_0_10px_rgba(0,255,65,0.15)] animate-in fade-in"
              >
                <div className="flex items-center space-x-2 min-w-0 flex-1">
                  <div className={`p-1 border shrink-0 ${
                    isAbove ? 'bg-[#00FF41]/20 border-[#00FF41] text-[#00FF41]' : 'bg-red-500/20 border-red-500 text-red-400'
                  }`}>
                    {isAbove ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center space-x-1.5 flex-wrap">
                      <span className="font-bold text-white">${ev.alert.tokenTicker}</span>
                      <span className="text-[10px] text-[#D4AF37] font-bold">
                        {isAbove ? '≥' : '≤'} ${ev.alert.targetPrice}
                      </span>
                      <span className="text-[9px] px-1 bg-[#00FF41] text-black font-bold uppercase">
                        HIT @ ${ev.currentPrice}
                      </span>
                    </div>
                    <div className="text-[9px] text-gray-400 truncate">
                      {ev.alert.label}
                    </div>
                  </div>
                </div>

                <div className="flex items-center space-x-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => scrollToGem(ev.alert.tokenTicker)}
                    className="px-2 py-1 bg-[#00FF41] hover:bg-[#00e039] text-black font-bold text-[9px] uppercase transition-transform active:scale-95"
                    title="Jump to token card"
                  >
                    View
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDismiss(ev.alert.id)}
                    className="p-1 text-gray-500 hover:text-white"
                    title="Dismiss"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

      </div>
    </div>
  );
};
