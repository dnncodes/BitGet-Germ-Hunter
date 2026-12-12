import React, { useState } from 'react';
import { VETTED_CHANNELS, TELEGRAM_ALPHA_FEED } from '../data/telegramFeeds';
import { TelegramWebhookDiagnostic } from './TelegramWebhookDiagnostic';
import { 
  Send, 
  ExternalLink, 
  Search, 
  Radio, 
  TrendingUp, 
  Flame, 
  CheckCircle2,
  Filter,
  Users
} from 'lucide-react';

export const TelegramAlphaRadar: React.FC = () => {
  const [selectedChannel, setSelectedChannel] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const filteredPosts = TELEGRAM_ALPHA_FEED.filter(post => {
    const matchesChannel = selectedChannel === 'all' || post.channel === selectedChannel;
    const matchesSearch = searchQuery === '' || 
      post.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      post.content.toLowerCase().includes(searchQuery.toLowerCase()) ||
      post.tags.some(t => t.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesChannel && matchesSearch;
  });

  return (
    <div className="space-y-4">
      {/* Real-time Telegram Webhook & Node Connection Diagnostic Panel */}
      <TelegramWebhookDiagnostic />
      
      {/* Vetted Channels Overview Grid */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-xs font-mono uppercase tracking-wider text-[#D4AF37] font-bold flex items-center gap-2">
            <Radio className="w-3.5 h-3.5 text-blue-400 animate-pulse" />
            6 VETTED TELEGRAM ALPHA CHANNELS (MONITORED 24/7)
          </h2>
          <span className="text-[10px] font-mono text-gray-500">LIVE POLLING STREAM ACTIVE</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {VETTED_CHANNELS.map((ch, idx) => (
            <div 
              key={idx}
              className={`p-3 border transition-all ${
                selectedChannel === ch.name
                  ? 'bg-[#1A1A1A] border-[#D4AF37]'
                  : 'bg-[#121212] border-[#333] hover:border-gray-500'
              }`}
            >
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-bold text-white text-xs font-mono flex items-center gap-1.5 uppercase">
                    {ch.name}
                  </h3>
                  <a 
                    href={ch.url} 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="text-[10px] font-mono text-blue-400 hover:underline flex items-center gap-1 mt-0.5"
                  >
                    <span>{ch.handle}</span>
                    <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                </div>
                <span className="text-[9px] font-mono px-1.5 py-0.5 bg-black text-gray-300 border border-[#333]">
                  {ch.badge}
                </span>
              </div>

              <p className="text-[11px] text-gray-400 mt-2 line-clamp-2 font-mono">
                {ch.description}
              </p>

              <div className="mt-2.5 pt-2 border-t border-[#222] flex items-center justify-between text-[10px] font-mono">
                <span className="text-gray-500 flex items-center gap-1">
                  <Users className="w-3 h-3 text-gray-400" /> {ch.followers}
                </span>
                <button
                  onClick={() => setSelectedChannel(selectedChannel === ch.name ? 'all' : ch.name)}
                  className={`text-[10px] px-2 py-0.5 border font-mono transition-colors uppercase ${
                    selectedChannel === ch.name
                      ? 'bg-[#D4AF37] text-black border-[#D4AF37] font-bold'
                      : 'bg-black text-gray-400 border-[#333] hover:text-white'
                  }`}
                >
                  {selectedChannel === ch.name ? 'ACTIVE' : 'FILTER'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Feed Filters & Search Bar */}
      <div className="bg-[#121212] border border-[#333] p-3 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-3.5 h-3.5 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter keywords, tickers ($SMESH, $NXUSD)..."
            className="w-full pl-8 pr-3 py-1 bg-black border border-[#333] text-xs font-mono text-white focus:outline-none focus:border-[#D4AF37]"
          />
        </div>

        <div className="flex items-center space-x-1.5 w-full sm:w-auto overflow-x-auto text-[11px] font-mono">
          <button
            onClick={() => setSelectedChannel('all')}
            className={`px-2.5 py-1 border whitespace-nowrap transition-colors uppercase ${
              selectedChannel === 'all'
                ? 'bg-[#1A1A1A] text-[#D4AF37] border-[#D4AF37] font-bold'
                : 'bg-black text-gray-400 border-[#222] hover:text-white'
            }`}
          >
            All Feeds
          </button>
          {VETTED_CHANNELS.map((ch, idx) => (
            <button
              key={idx}
              onClick={() => setSelectedChannel(ch.name)}
              className={`px-2 py-1 border whitespace-nowrap transition-colors uppercase ${
                selectedChannel === ch.name
                  ? 'bg-[#1A1A1A] text-blue-400 border-blue-400 font-bold'
                  : 'bg-black text-gray-400 border-[#222] hover:text-white'
              }`}
            >
              {ch.name.split(' ')[0]}
            </button>
          ))}
        </div>
      </div>

      {/* Feed Stream */}
      <div className="space-y-3">
        {filteredPosts.length === 0 ? (
          <div className="p-8 text-center bg-[#121212] border border-[#333]">
            <p className="text-gray-400 font-mono text-xs">NO SIGNALS MATCH YOUR SEARCH IN TELEGRAM RADAR.</p>
          </div>
        ) : (
          filteredPosts.map((post) => (
            <div 
              key={post.id}
              className="bg-[#121212] border border-[#333] hover:border-gray-600 p-3.5 shadow-lg transition-all"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#222] pb-2 mb-2.5">
                <div className="flex items-center space-x-2 flex-wrap text-[10px] font-mono">
                  <span className="px-1.5 py-0.5 bg-black text-blue-400 border border-[#333] font-bold flex items-center gap-1 uppercase">
                    <Send className="w-2.5 h-2.5" /> {post.channel}
                  </span>
                  <span className="px-1.5 py-0.5 bg-black text-gray-300 border border-[#222] uppercase">
                    {post.category}
                  </span>
                  <span className="px-1.5 py-0.5 bg-black text-[#00FF41] border border-[#00FF41]/40 uppercase font-bold">
                    {post.sentiment}
                  </span>
                </div>
                <div className="flex items-center space-x-2 text-[10px] font-mono text-gray-500">
                  <span>{post.date}</span>
                  <a
                    href={post.channel_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-400 hover:underline flex items-center gap-0.5"
                  >
                    <span>Channel</span>
                    <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                </div>
              </div>

              <h4 className="text-sm font-bold text-white mb-1.5 font-sans">
                {post.title}
              </h4>

              <p className="text-xs text-gray-300 leading-relaxed bg-black p-2.5 border border-[#222] font-mono">
                {post.content}
              </p>

              <div className="mt-2 flex items-center space-x-1.5 flex-wrap gap-y-1 text-[10px] font-mono">
                <span className="text-gray-500">SIGNALS:</span>
                {post.tags.map((tag, idx) => (
                  <span 
                    key={idx}
                    className="px-1.5 py-0.5 bg-[#1A1A1A] text-[#D4AF37] border border-[#333]"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
