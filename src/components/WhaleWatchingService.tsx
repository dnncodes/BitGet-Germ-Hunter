import React, { useState, useEffect } from 'react';
import { 
  Bell, 
  BellRing, 
  ShieldCheck, 
  Volume2, 
  ExternalLink, 
  Sliders, 
  Sparkles, 
  Radio, 
  CheckCircle2, 
  X, 
  Play, 
  Flame,
  Activity
} from 'lucide-react';
import { whaleWatcher } from '../utils/whaleWatcher';
import { WhaleAlertEvent, GoldenGerm } from '../types';
import { get_uniswap_swap_url, get_dexscreener_url } from '../utils/blockchain';

interface WhaleWatchingServiceProps {
  gems: GoldenGerm[];
}

export const WhaleWatchingService: React.FC<WhaleWatchingServiceProps> = ({ gems }) => {
  const [permission, setPermission] = useState<NotificationPermission>('default');
  const [activeAlerts, setActiveAlerts] = useState<WhaleAlertEvent[]>([]);
  const [toastAlert, setToastAlert] = useState<WhaleAlertEvent | null>(null);
  const [threshold, setThreshold] = useState<number>(50000);
  const [showConfigModal, setShowConfigModal] = useState<boolean>(false);
  const [isServiceActive, setIsServiceActive] = useState<boolean>(true);

  // Initialize tracked tokens in whale watcher
  useEffect(() => {
    const tracked = gems.map((g) => ({
      address: g.contract_address,
      ticker: g.ticker,
      tokenName: g.token_name,
      chain: g.chain
    }));
    whaleWatcher.registerTrackedTokens(tracked);
  }, [gems]);

  // Check initial permission & start watcher
  useEffect(() => {
    setPermission(whaleWatcher.getPermissionStatus());

    // Subscribe to whale alert events
    const unsubscribe = whaleWatcher.subscribe((event) => {
      setActiveAlerts((prev) => [event, ...prev.slice(0, 19)]);
      setToastAlert(event);

      // Auto-hide toast after 7 seconds
      setTimeout(() => {
        setToastAlert((curr) => (curr?.id === event.id ? null : curr));
      }, 7000);
    });

    whaleWatcher.startWatcher();

    return () => {
      unsubscribe();
      whaleWatcher.stopWatcher();
    };
  }, []);

  const handleRequestPermission = async () => {
    const status = await whaleWatcher.requestNotificationPermission();
    setPermission(status);
  };

  const handleTestAlert = () => {
    const sampleToken = gems[0] || {
      ticker: 'VIRTUAL',
      token_name: 'Virtual Protocol',
      chain: 'Base',
      contract_address: '0x0b3e328455c4059eeb9e3f84b5543f74e24e7e1b'
    };
    whaleWatcher.triggerTestWhaleAlert(sampleToken.ticker, 78500);
  };

  const handleThresholdChange = (val: number) => {
    setThreshold(val);
    whaleWatcher.setThreshold(val);
  };

  return (
    <>
      {/* Floating Whale Radar Control Button (Bottom Right, Desktop/Tablet only to prevent mobile overlap) */}
      <div className="hidden sm:flex fixed bottom-4 right-4 z-40 items-center space-x-2">
        <button
          id="btn-open-whale-watcher-service"
          onClick={() => setShowConfigModal(true)}
          className="px-3 py-2 bg-[#0A0A0A] hover:bg-[#141414] border border-[#00FF41]/40 hover:border-[#00FF41] text-white text-xs font-mono shadow-2xl flex items-center space-x-2 transition-all group backdrop-blur-md"
        >
          <div className="relative">
            <span className="text-sm">🐋</span>
            <span className="w-2 h-2 rounded-full bg-[#00FF41] absolute -top-0.5 -right-0.5 animate-ping"></span>
          </div>
          <div className="text-left">
            <div className="flex items-center space-x-1.5">
              <span className="font-bold text-[#00FF41] text-[11px]">WHALE WATCHER</span>
              <span className="text-[9px] px-1 bg-[#00FF41]/20 text-[#00FF41] font-bold">&gt;$50K</span>
            </div>
            <div className="text-[9px] text-gray-400">
              {permission === 'granted' ? 'Push Alerts ON ✅' : 'Enable Browser Push 🔔'}
            </div>
          </div>
        </button>
      </div>

      {/* Floating In-App Whale Buy Toast Banner */}
      {toastAlert && (
        <div
          id="toast-whale-buy-alert"
          className="fixed top-16 right-4 z-50 max-w-sm w-full bg-[#0D0D0D] border-2 border-[#00FF41] p-3.5 shadow-[0_0_30px_rgba(0,255,65,0.25)] animate-in slide-in-from-right duration-300 font-mono"
        >
          <div className="flex items-start justify-between">
            <div className="flex items-center space-x-2">
              <span className="text-xl">🐋</span>
              <div>
                <div className="flex items-center space-x-1.5">
                  <span className="text-xs font-bold text-[#00FF41]">WHALE BUY DETECTED!</span>
                  <span className="text-[9px] px-1 bg-[#1A1A1A] text-gray-300 border border-[#333]">
                    {toastAlert.chain}
                  </span>
                </div>
                <div className="text-base font-bold text-white mt-0.5">
                  ${toastAlert.amountUsd.toLocaleString()}{' '}
                  <span className="text-[#00FF41]">${toastAlert.ticker}</span>
                </div>
              </div>
            </div>

            <button
              onClick={() => setToastAlert(null)}
              className="text-gray-400 hover:text-white p-1"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="mt-2 text-[10px] text-gray-300 bg-black/60 p-1.5 border border-[#222]">
            <div className="text-gray-500 text-[8px] uppercase">SMART MONEY ENTITY</div>
            <div className="text-[#D4AF37] font-bold truncate">{toastAlert.walletLabel}</div>
            <div className="text-gray-400 truncate">Wallet: {toastAlert.wallet}</div>
          </div>

          <div className="mt-2.5 pt-2 border-t border-[#222] flex items-center justify-between text-[10px]">
            <a
              href={get_uniswap_swap_url(toastAlert.contractAddress, toastAlert.chain)}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#FF007A] hover:underline flex items-center space-x-1 font-bold"
            >
              <span>UNISWAP</span>
              <ExternalLink className="w-2.5 h-2.5" />
            </a>

            <a
              href={get_dexscreener_url(toastAlert.contractAddress, toastAlert.chain)}
              target="_blank"
              rel="noopener noreferrer"
              className="text-gray-300 hover:text-white flex items-center space-x-1"
            >
              <span>DEXSCREENER</span>
              <ExternalLink className="w-2.5 h-2.5" />
            </a>
          </div>
        </div>
      )}

      {/* Configuration & Live Whale Alerts Modal */}
      {showConfigModal && (
        <div
          id="modal-whale-watcher-config"
          className="fixed inset-0 bg-black/85 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={() => setShowConfigModal(false)}
        >
          <div
            className="bg-[#0E0E0E] border border-[#333] max-w-xl w-full p-5 sm:p-6 shadow-2xl relative max-h-[85vh] overflow-y-auto font-mono text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-[#222] pb-3 mb-4">
              <div className="flex items-center space-x-2.5">
                <span className="text-2xl">🐋</span>
                <div>
                  <div className="flex items-center space-x-2">
                    <h3 className="text-sm font-bold text-white font-sans uppercase tracking-wider">
                      Whale Watching & Real-Time Push Notification Engine
                    </h3>
                  </div>
                  <p className="text-[10px] text-gray-400 mt-0.5">
                    Listens on-chain for transactions &gt; $50k on all active Golden Germ contract addresses
                  </p>
                </div>
              </div>

              <button
                onClick={() => setShowConfigModal(false)}
                className="text-gray-400 hover:text-white p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Permission Status & Activation Action */}
            <div className="bg-black border border-[#222] p-3.5 mb-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] text-gray-500 uppercase">BROWSER NOTIFICATION PERMISSION</div>
                  <div className="flex items-center space-x-2 mt-0.5">
                    {permission === 'granted' ? (
                      <span className="text-[#00FF41] font-bold flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#00FF41]" />
                        <span>GRANTED & ACTIVE (Background Push Enabled)</span>
                      </span>
                    ) : permission === 'denied' ? (
                      <span className="text-red-400 font-bold">
                        DENIED (Check browser settings to allow notifications)
                      </span>
                    ) : (
                      <span className="text-[#D4AF37] font-bold">
                        NOT ENABLED YET (Click button below)
                      </span>
                    )}
                  </div>
                </div>

                {permission !== 'granted' && (
                  <button
                    id="btn-request-browser-notification-permission"
                    onClick={handleRequestPermission}
                    className="px-3 py-1.5 bg-[#00FF41] hover:bg-[#00dd38] text-black font-bold text-xs flex items-center space-x-1.5 shadow-md"
                  >
                    <BellRing className="w-3.5 h-3.5" />
                    <span>ENABLE BROWSER PUSH</span>
                  </button>
                )}
              </div>

              {/* Threshold Selector */}
              <div className="pt-3 border-t border-[#1C1C1C] flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] text-gray-400">ALERT TRIGGER THRESHOLD:</span>
                <div className="flex items-center space-x-1.5">
                  {[25000, 50000, 100000].map((val) => (
                    <button
                      key={val}
                      onClick={() => handleThresholdChange(val)}
                      className={`px-2.5 py-1 border text-[10px] ${
                        threshold === val
                          ? 'bg-[#D4AF37] text-black border-[#D4AF37] font-bold'
                          : 'bg-[#141414] text-gray-400 border-[#333] hover:text-white'
                      }`}
                    >
                      ${val / 1000}K+
                    </button>
                  ))}
                </div>
              </div>

              {/* Test Trigger Button */}
              <div className="pt-2 border-t border-[#1C1C1C] flex items-center justify-between">
                <span className="text-[10px] text-gray-400">Verify push pipeline & sound:</span>
                <button
                  id="btn-trigger-test-whale-notification"
                  onClick={handleTestAlert}
                  className="px-3 py-1 bg-[#1A1A1A] hover:bg-[#252525] border border-[#333] hover:border-[#00FF41] text-white text-[10px] flex items-center space-x-1.5 transition-all"
                >
                  <Play className="w-2.5 h-2.5 text-[#00FF41] fill-[#00FF41]" />
                  <span>TRIGGER TEST $78.5K WHALE BUY</span>
                </button>
              </div>
            </div>

            {/* Live Tracked Tokens & Recent Whale Alerts Stream */}
            <div className="space-y-3">
              <div className="flex items-center justify-between text-[10px] text-gray-400">
                <span className="uppercase text-white font-bold">
                  RECENT LIVE WHALE INFLOWS ({activeAlerts.length})
                </span>
                <span className="text-[#00FF41]">Listening on {gems.length} Contracts</span>
              </div>

              <div className="space-y-2 max-h-52 overflow-y-auto">
                {activeAlerts.length === 0 ? (
                  <div className="bg-black/50 border border-[#222] p-4 text-center text-gray-500">
                    Listening for on-chain block transactions &gt; ${threshold.toLocaleString()}...
                  </div>
                ) : (
                  activeAlerts.map((alert) => (
                    <div
                      key={alert.id}
                      className="bg-black border border-[#262626] p-2.5 flex items-center justify-between"
                    >
                      <div className="flex items-center space-x-2.5">
                        <span className="text-base">🐋</span>
                        <div>
                          <div className="flex items-center space-x-1.5">
                            <span className="font-bold text-white">${alert.ticker}</span>
                            <span className="text-[9px] px-1 bg-[#1A1A1A] text-gray-400 border border-[#333]">
                              {alert.chain}
                            </span>
                            <span className="text-[#00FF41] font-bold">
                              +${alert.amountUsd.toLocaleString()}
                            </span>
                          </div>
                          <div className="text-[9px] text-gray-400 truncate max-w-xs mt-0.5">
                            {alert.walletLabel} • {alert.wallet}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center space-x-1.5">
                        <a
                          href={get_uniswap_swap_url(alert.contractAddress, alert.chain)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2 py-1 bg-[#141414] hover:bg-[#202020] border border-[#333] text-gray-300 text-[9px] flex items-center space-x-1"
                        >
                          <span>TRADE</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
