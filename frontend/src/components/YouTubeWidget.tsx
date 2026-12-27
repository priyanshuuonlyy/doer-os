import React, { useState } from 'react';
import { Headphones, Play } from 'lucide-react';
import GlassCard from './GlassCard';
import { useAppState } from '../context/AppStateProvider';

type YTItem = {
  videoId: string;
  title: string;
  channel: string;
  thumb?: string;
};

const YouTubeWidget: React.FC = () => {
  const { rocket } = useAppState();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<YTItem[]>([]);
  const [current, setCurrent] = useState<{ videoId: string; mode: 'audio' | 'video' } | null>(
    null,
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const search = async () => {
    try {
      setLoading(true);
      setError('');
      rocket.trigger();
      const r = await fetch(`/api/youtube/search?q=${encodeURIComponent(query || 'lofi')}`);
      const data = await r.json();
      if (data.error) throw new Error(data.error);
      setResults(data.items || []);
    } catch (e: any) {
      setError(e.message || 'Search failed');
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <GlassCard>
      <div className="flex items-center justify-between mb-3">
        <div>
          <p className="card-sub">YouTube</p>
          <p className="card-title">Search & Play</p>
        </div>
        <button
          className="glass px-3 py-2 rounded-xl text-xs"
          onClick={() => {
            setQuery('lofi');
            search();
          }}
        >
          Quick lofi
        </button>
      </div>
      <div className="flex gap-2 mb-3">
        <input
          className="glass flex-1 rounded-xl px-3 py-2 text-sm"
          placeholder="Search YouTube music..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && search()}
        />
        <button className="glass px-4 py-2 rounded-xl text-sm" onClick={search} disabled={loading}>
          {loading ? '...' : 'Search'}
        </button>
      </div>
      {error && <p className="text-xs text-rose-300 mb-2">{error}</p>}
      <div className="space-y-2">
        {results.map((item) => (
          <div key={item.videoId} className="glass p-3 rounded-xl">
            <div className="flex gap-3">
              {item.thumb && (
                <img src={item.thumb} className="w-20 h-12 rounded-lg object-cover" alt="" />
              )}
              <div className="flex-1">
                <p className="font-semibold text-sm line-clamp-2">{item.title}</p>
                <p className="text-xs text-slate-400">{item.channel}</p>
                <div className="flex gap-2 mt-2">
                  <button
                    className="glass px-3 py-1 rounded-lg text-xs flex items-center gap-1"
                    onClick={() => {
                      setCurrent({ videoId: item.videoId, mode: 'audio' });
                      rocket.trigger();
                    }}
                  >
                    <Headphones size={14} /> Audio
                  </button>
                  <button
                    className="glass px-3 py-1 rounded-lg text-xs flex items-center gap-1"
                    onClick={() => {
                      setCurrent({ videoId: item.videoId, mode: 'video' });
                      rocket.trigger();
                    }}
                  >
                    <Play size={14} /> Video
                  </button>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {current && (
        <div className="mt-4 glass p-3 rounded-xl space-y-2">
          <p className="text-sm">Now playing ({current.mode})</p>
          <div className={current.mode === 'audio' ? 'h-0 overflow-hidden' : 'aspect-video'}>
            <iframe
              className="w-full h-full rounded-xl"
              src={`https://www.youtube.com/embed/${current.videoId}?autoplay=1`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
          {current.mode === 'audio' && (
            <p className="text-xs text-slate-400">
              Audio-only: video is hidden, audio keeps playing from the embedded player.
            </p>
          )}
        </div>
      )}
    </GlassCard>
  );
};

export default YouTubeWidget;
