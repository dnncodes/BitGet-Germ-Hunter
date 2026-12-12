import React, { useState, useEffect } from 'react';
import { BellRing, CheckCircle2, ExternalLink, X } from 'lucide-react';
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

  useEffect(() => {
    const tracked = gems.map((g) => ({
      address: g.contract_address,
      ticker: g.ticker,
      tokenName: g.token_name,
      chain: g.chain,
    }));
    whaleWatcher.registerTrackedTokens(tracked);
  }, [gems]);

  useEffect(() => {
    setPermission(whaleWatcher.getPermissionStatus());

    const unsubscribe = whaleWatcher.subscribe((event) => {
      setActiveAlerts((prev) => [event, ...prev.slice(0, 19)]);
      setToastAlert(event);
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

  const handleThresholdChange = (val: number) => {
    setThreshold(val);
    whaleWatcher.setThreshold(val);
  };

  return (
    <>
      <div className="hidden sm:flex fixed bottom-4 right-4 z-40 items-center space-x-2">
        <button
          id="btn-open-whale-watcher-service"
          onClick={() => setShowConfigModal(true)}
          className="px-3 py-2 bg-[#0A0A0A] hover:bg-[#141414] border border-[#00FF41]/40 hover:border-[#00FF41] text-white text-xs font-mono shadow-2xl flex items-center space-x-2 transition-all cursor-pointer"
        >
          <span className="text-sm">🐋</span>
          <div className="text-left">
            <div className="flex items-center space-x-1.5">
              <span className="font-bold text-[#00FF41] text-[11px]">FLOW ALERTS</span>
              <span className="text-[9px] px-1 bg-[#00FF41]/20 text-[#00FF41] font-bold">
                &gt;${threshold / 1000}K
              </span>
            </div>
            <div className="text-[9px] text-gray-400">
              {permission === 'granted' ? 'Browser Push ON' : 'Configure Push'}
            </div>
          </div>
        </button>
      </div>

      {toastAlert && (
        <div
          id="toast-whale-buy-alert"
          className="fixed top-16 right-4 z-50 max-w-sm w-full bg-[#0D0D0D] border-2 border-[#00FF41] p-3.5 font-mono"
        >
          <div className="flex items-start justify-between">
            <div>
              <div className="flex items-center space-x-1.5">
                <span className="text-xs font-bold text-[#00FF41]">VERIFIED LARGE FLOW</span>
                <span className="text-[9px] px-1 bg-[#1A1A1A] text-gray-300 border border-[#333]">
                  {toastAlert.chain}
                </span>
              </div>
              <div className="text-base font-bold text-white mt-0.5">
                ${toastAlert.amountUsd.toLocaleString()}{' '}
                <span className="text-[#00FF41]">${toastAlert.ticker}</span>
              </div>
            </div>
            <button onClick={() => setToastAlert(null)} className="text-gray-400 hover:text-white p-1">
              <X className="w-3.5 h-3.5" />
            </button>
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
            <div className="flex items-start justify-between border-b border-[#222] pb-3 mb-4">
              <div>
                <h3 className="text-sm font-bold text-white font-sans uppercase tracking-wider">
                  Large-Flow Push Notification Settings
                </h3>
                <p className="text-[10px] text-gray-400 mt-0.5">
                  Notifies only on verified on-chain flow events exceeding your threshold. Simulated alerts are disabled.
                </p>
              </div>
              <button onClick={() => setShowConfigModal(false)} className="text-gray-400 hover:text-white p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-black border border-[#222] p-3.5 mb-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] text-gray-500 uppercase">BROWSER NOTIFICATION PERMISSION</div>
                  <div className="mt-0.5">
                    {permission === 'granted' ? (
                      <span className="text-[#00FF41] font-bold flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>GRANTED</span>
                      </span>
                    ) : permission === 'denied' ? (
                      <span className="text-red-400 font-bold">DENIED (Check browser settings)</span>
                    ) : (
                      <span className="text-[#D4AF37] font-bold">NOT ENABLED YET</span>
                    )}
                  </div>
                </div>
                {permission !== 'granted' && (
                  <button
                    id="btn-request-browser-notification-permission"
                    onClick={handleRequestPermission}
                    className="px-3 py-1.5 bg-[#00FF41] hover:bg-[#00dd38] text-black font-bold text-xs flex items-center space-x-1.5 cursor-pointer"
                  >
                    <BellRing className="w-3.5 h-3.5" />
                    <span>ENABLE PUSH</span>
                  </button>
                )}
              </div>

              <div className="pt-3 border-t border-[#1C1C1C] flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] text-gray-400">ALERT TRIGGER THRESHOLD:</span>
                <div className="flex items-center space-x-1.5">
                  {[25000, 50000, 100000].map((val) => (
                    <button
                      key={val}
                      onClick={() => handleThresholdChange(val)}
                      className={`px-2.5 py-1 border text-[10px] cursor-pointer ${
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
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-[10px] text-gray-400">
                <span className="uppercase text-white font-bold">VERIFIED FLOW EVENTS ({activeAlerts.length})</span>
                <span className="text-[#00FF41]">Tracking {gems.length} live contracts</span>
              </div>
              {activeAlerts.length === 0 ? (
                <div className="bg-black/50 border border-[#222] p-4 text-center text-gray-500">
                  No verified indexed whale swap events received above ${threshold.toLocaleString()} yet.
                </div>
              ) : (
                <div className="space-y-2 max-h-52 overflow-y-auto">
                  {activeAlerts.map((alert) => (
                    <div key={alert.id} className="bg-black border border-[#262626] p-2.5 flex items-center justify-between">
                      <div>
                        <span className="font-bold text-white">${alert.ticker}</span>{' '}
                        <span className="text-[#00FF41] font-bold">+${alert.amountUsd.toLocaleString()}</span>
                        <div className="text-[9px] text-gray-400">{alert.walletLabel} • {alert.wallet}</div>
                      </div>
                      <a
                        href={get_dexscreener_url(alert.contractAddress, alert.chain)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2 py-1 bg-[#141414] border border-[#333] text-gray-300 text-[9px] flex items-center gap-1"
                      >
                        <span>DEX</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
