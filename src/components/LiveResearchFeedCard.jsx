import { useEffect, useRef, useState } from 'react';
import { BookOpen, ExternalLink, Loader2, Search, Sparkles, Telescope } from 'lucide-react';
import {
  pushLiveRunEvent,
  subscribeDoerLive,
  updateLiveNasaImages,
  updateLiveResearch,
} from '../services/doerLiveBus.js';
import {
  STUDENT_TOPIC_PRESETS,
  detectSpaceTopic,
  fetchNasaSpaceImages,
  searchFreeStudentKnowledge,
} from '../services/openKnowledgeClient.js';

const SOURCE_LABELS = {
  nasa: 'NASA',
  openalex: 'OpenAlex',
  arxiv: 'arXiv',
  europepmc: 'Europe PMC',
  pubmed: 'PubMed',
  wikipedia: 'Wikipedia',
  openlibrary: 'Open Library',
  spaceflight: 'Spaceflight News',
};

const FREE_SOURCE_LIST = 'NASA · OpenAlex · arXiv · Europe PMC · PubMed · Wikipedia · Open Library · Spaceflight News';

function formatSourceLabel(key = '') {
  const normalized = `${key || ''}`.trim().toLowerCase();
  return SOURCE_LABELS[normalized] || key;
}

function safeExternalUrl(url = '') {
  const cleaned = `${url || ''}`.trim();
  return /^https?:\/\//i.test(cleaned) ? cleaned : '';
}

function getResultYear(item) {
  if (item?.year) return `${item.year}`;
  if (item?.date && `${item.date}`.length >= 4) return `${item.date}`.slice(0, 4);
  return '';
}

function getResultSnippet(item) {
  return `${item?.snippet || item?.description || ''}`.trim();
}

function ResultCard({ item }) {
  const [imageFailed, setImageFailed] = useState(false);
  const href = safeExternalUrl(item?.url);
  const thumb = safeExternalUrl(item?.imageUrl);
  const showThumb = Boolean(thumb) && !imageFailed;
  const year = getResultYear(item);
  const snippet = getResultSnippet(item);
  const isNasa = /nasa/i.test(item?.source || '');

  return (
    <article
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        padding: 16,
        borderRadius: 16,
        minWidth: 0,
        height: '100%',
        boxSizing: 'border-box',
        overflowWrap: 'anywhere',
        wordBreak: 'break-word',
        background: 'rgba(255, 255, 255, 0.04)',
        border: isNasa
          ? '1px solid rgba(112, 161, 255, 0.24)'
          : '1px solid rgba(255, 255, 255, 0.1)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
      }}
    >
      {showThumb ? (
        <div
          style={{
            width: '100%',
            aspectRatio: '16 / 9',
            borderRadius: 10,
            overflow: 'hidden',
            background: 'rgba(6, 11, 22, 0.55)',
            border: '1px solid rgba(255, 255, 255, 0.08)',
            flexShrink: 0,
          }}
        >
          <img
            alt={item?.title || 'Research preview'}
            loading="lazy"
            onError={() => setImageFailed(true)}
            src={thumb}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              display: 'block',
            }}
          />
        </div>
      ) : null}

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          flexWrap: 'wrap',
          minWidth: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', minWidth: 0 }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              fontSize: 11,
              fontWeight: 600,
              padding: '3px 9px',
              borderRadius: 999,
              background: isNasa ? 'rgba(112, 161, 255, 0.15)' : 'rgba(124, 243, 215, 0.12)',
              border: isNasa
                ? '1px solid rgba(112, 161, 255, 0.34)'
                : '1px solid rgba(124, 243, 215, 0.28)',
              color: isNasa ? '#a8c7ff' : '#7cf3d7',
              overflowWrap: 'anywhere',
            }}
          >
            {isNasa ? <Telescope size={11} /> : <BookOpen size={11} />}
            {item?.source || 'Open Knowledge'}
          </span>

          {year ? (
            <span
              style={{
                fontSize: 11,
                padding: '3px 8px',
                borderRadius: 999,
                background: 'rgba(255, 255, 255, 0.06)',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                color: 'rgba(238, 242, 247, 0.76)',
              }}
            >
              {year}
            </span>
          ) : null}
        </div>

        {href ? (
          <a
            aria-label={`Open ${item?.title || 'source'} in new tab`}
            href={href}
            rel="noopener noreferrer"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 28,
              height: 28,
              borderRadius: 8,
              color: isNasa ? '#a8c7ff' : '#7cf3d7',
              background: 'rgba(255, 255, 255, 0.04)',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              flexShrink: 0,
            }}
            target="_blank"
            title="Open source"
          >
            <ExternalLink size={13} />
          </a>
        ) : null}
      </div>

      <h3
        style={{
          margin: 0,
          fontSize: 14,
          fontWeight: 600,
          lineHeight: 1.42,
          color: '#f8fafc',
          overflowWrap: 'anywhere',
        }}
      >
        {item?.title || 'Untitled result'}
      </h3>

      {snippet ? (
        <p
          style={{
            margin: 0,
            fontSize: 12.5,
            lineHeight: 1.55,
            color: 'rgba(238, 242, 247, 0.72)',
            overflowWrap: 'anywhere',
            flex: 1,
          }}
        >
          {snippet}
        </p>
      ) : null}

      {item?.credit ? (
        <div
          style={{
            marginTop: 'auto',
            paddingTop: 4,
            fontSize: 11,
            color: 'rgba(168, 199, 255, 0.78)',
            overflowWrap: 'anywhere',
          }}
        >
          {item.credit}
        </div>
      ) : null}
    </article>
  );
}

/**
 * Transparent glassmorphic live research feed synced with Doer OS's cross-surface event bus.
 * Queries free zero-key APIs, streams trace events to Run, and pushes NASA imagery to ZenSpace.
 */
export function LiveResearchFeedCard({ className = '', style = {} }) {
  const [live, setLive] = useState({
    activeQuery: '',
    spaceTopic: '',
    isSearching: false,
    runEvents: [],
    researchResults: [],
    sourceBreakdown: {},
    nasaImages: [],
    activeResearchUpdatedAt: null,
  });
  const [queryInput, setQueryInput] = useState('');
  const [isLocalSearching, setIsLocalSearching] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    const unsubscribe = subscribeDoerLive(setLive);
    return () => {
      mountedRef.current = false;
      unsubscribe();
    };
  }, []);

  const isBusy = isLocalSearching || live.isSearching;
  const sources = Object.entries(live.sourceBreakdown || {});
  const results = Array.isArray(live.researchResults) ? live.researchResults : [];
  const normalizedActiveQuery = `${live.activeQuery || ''}`.trim().toLowerCase();

  async function runLiveSearch(rawQuery) {
    const cleanQuery = `${rawQuery || ''}`.trim();
    if (!cleanQuery || isLocalSearching) return;

    setQueryInput(cleanQuery);
    setErrorMessage('');
    setIsLocalSearching(true);

    const detectedSpaceTopic = detectSpaceTopic(cleanQuery);

    pushLiveRunEvent({
      stage: 'Research',
      source: 'Open Knowledge',
      detail: `Searching free zero-key APIs for "${cleanQuery}"`,
      status: 'running',
      query: cleanQuery,
    });

    if (detectedSpaceTopic) {
      pushLiveRunEvent({
        stage: 'ZenSpace',
        source: 'NASA Image Library',
        detail: `Syncing NASA visuals for "${detectedSpaceTopic}"`,
        status: 'running',
        query: cleanQuery,
      });
    }

    try {
      const [knowledgeRes, nasaRes] = await Promise.allSettled([
        searchFreeStudentKnowledge(cleanQuery),
        detectedSpaceTopic ? fetchNasaSpaceImages(detectedSpaceTopic, 4) : Promise.resolve([]),
      ]);

      if (knowledgeRes.status === 'fulfilled') {
        const payload = knowledgeRes.value || {};
        const nextResults = Array.isArray(payload.results) ? payload.results : [];
        const nextBreakdown =
          payload.sourceBreakdown && typeof payload.sourceBreakdown === 'object'
            ? payload.sourceBreakdown
            : {};

        updateLiveResearch({
          query: payload.query || cleanQuery,
          results: nextResults,
          sourceBreakdown: nextBreakdown,
        });

        pushLiveRunEvent({
          stage: 'Research',
          source: 'Open Knowledge',
          detail:
            nextResults.length > 0
              ? `Synced ${nextResults.length} results across ${Object.keys(nextBreakdown).length || 1} sources`
              : `No live hits returned for "${cleanQuery}"`,
          status: nextResults.length > 0 ? 'done' : 'warn',
          query: cleanQuery,
          count: nextResults.length,
        });

        if (!detectedSpaceTopic) {
          const embeddedNasa = nextResults.filter(
            (item) => safeExternalUrl(item?.imageUrl) && /nasa/i.test(item?.source || ''),
          );
          if (embeddedNasa.length > 0) {
            updateLiveNasaImages({ topic: cleanQuery, images: embeddedNasa });
            pushLiveRunEvent({
              stage: 'ZenSpace',
              source: 'NASA Image Library',
              detail: `Synced ${embeddedNasa.length} NASA visuals from research results`,
              status: 'done',
              query: cleanQuery,
              count: embeddedNasa.length,
            });
          }
        }
      } else {
        pushLiveRunEvent({
          stage: 'Research',
          source: 'Open Knowledge',
          detail: `Live search encountered an issue for "${cleanQuery}"`,
          status: 'warn',
          query: cleanQuery,
        });
        if (mountedRef.current) {
          setErrorMessage('Could not reach live open knowledge feeds. Please try again.');
        }
      }

      if (detectedSpaceTopic) {
        if (nasaRes.status === 'fulfilled' && Array.isArray(nasaRes.value) && nasaRes.value.length > 0) {
          updateLiveNasaImages({ topic: detectedSpaceTopic, images: nasaRes.value });
          pushLiveRunEvent({
            stage: 'ZenSpace',
            source: 'NASA Image Library',
            detail: `Synced ${nasaRes.value.length} NASA images to ZenSpace`,
            status: 'done',
            query: cleanQuery,
            count: nasaRes.value.length,
            url: safeExternalUrl(nasaRes.value[0]?.url),
          });
        } else {
          pushLiveRunEvent({
            stage: 'ZenSpace',
            source: 'NASA Image Library',
            detail: `No NASA images available right now for "${detectedSpaceTopic}"`,
            status: 'warn',
            query: cleanQuery,
            count: 0,
          });
        }
      }
    } catch {
      pushLiveRunEvent({
        stage: 'Research',
        source: 'Open Knowledge',
        detail: `Unexpected error while searching "${cleanQuery}"`,
        status: 'warn',
        query: cleanQuery,
      });
      if (mountedRef.current) {
        setErrorMessage('Something went wrong while syncing live research results.');
      }
    } finally {
      if (mountedRef.current) {
        setIsLocalSearching(false);
      }
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    runLiveSearch(queryInput);
  }

  return (
    <section
      className={className}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 18,
        padding: 20,
        borderRadius: 20,
        minWidth: 0,
        boxSizing: 'border-box',
        background: 'rgba(6, 11, 22, 0.34)',
        backdropFilter: 'blur(18px)',
        WebkitBackdropFilter: 'blur(18px)',
        border: '1px solid rgba(124, 243, 215, 0.18)',
        color: '#eef2f7',
        overflowWrap: 'anywhere',
        ...style,
      }}
    >
      {/* Compact transparent header */}
      <header
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          padding: '14px 16px',
          borderRadius: 16,
          background: 'rgba(6, 11, 22, 0.34)',
          backdropFilter: 'blur(18px)',
          WebkitBackdropFilter: 'blur(18px)',
          border: '1px solid rgba(124, 243, 215, 0.18)',
          minWidth: 0,
          boxSizing: 'border-box',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
            minWidth: 0,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
            {isBusy ? (
              <Loader2 size={16} color="#7cf3d7" style={{ animation: 'spin 1s linear infinite', flexShrink: 0 }} />
            ) : (
              <BookOpen size={16} color="#7cf3d7" style={{ flexShrink: 0 }} />
            )}
            <div style={{ minWidth: 0 }}>
              <h2
                style={{
                  margin: 0,
                  fontSize: 13,
                  fontWeight: 600,
                  letterSpacing: '0.07em',
                  textTransform: 'uppercase',
                  color: '#7cf3d7',
                }}
              >
                Live Research Feed
              </h2>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', minWidth: 0 }}>
            {live.activeQuery ? (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 11.5,
                  padding: '4px 11px',
                  borderRadius: 999,
                  background: 'rgba(255, 255, 255, 0.06)',
                  border: '1px solid rgba(255, 255, 255, 0.14)',
                  color: 'rgba(238, 242, 247, 0.92)',
                  maxWidth: '100%',
                  overflowWrap: 'anywhere',
                }}
              >
                <Search size={12} color="#7cf3d7" style={{ flexShrink: 0 }} />
                <span>
                  {live.activeQuery.slice(0, 48)}
                  {live.activeQuery.length > 48 ? '…' : ''}
                </span>
              </span>
            ) : null}

            {results.length > 0 ? (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  fontSize: 11.5,
                  padding: '4px 10px',
                  borderRadius: 999,
                  background: 'rgba(124, 243, 215, 0.12)',
                  border: '1px solid rgba(124, 243, 215, 0.28)',
                  color: '#7cf3d7',
                  fontWeight: 600,
                }}
              >
                <Sparkles size={11} />
                {results.length} live
              </span>
            ) : null}
          </div>
        </div>

        {(sources.length > 0 || live.spaceTopic) && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, minWidth: 0 }}>
            {sources.map(([key, count]) => (
              <span
                key={key}
                style={{
                  fontSize: 11,
                  padding: '3px 10px',
                  borderRadius: 999,
                  background: 'rgba(0, 229, 170, 0.1)',
                  border: '1px solid rgba(0, 229, 170, 0.25)',
                  color: '#7cf3d7',
                }}
              >
                {formatSourceLabel(key)}: {count}
              </span>
            ))}

            {live.spaceTopic ? (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  fontSize: 11,
                  padding: '3px 10px',
                  borderRadius: 999,
                  background: 'rgba(112, 161, 255, 0.14)',
                  border: '1px solid rgba(112, 161, 255, 0.34)',
                  color: '#a8c7ff',
                }}
              >
                <Telescope size={11} />
                ZenSpace NASA: {live.spaceTopic}
              </span>
            ) : null}
          </div>
        )}
      </header>

      {/* One-click gesture-friendly topic chips */}
      <div
        aria-label="Research topic presets"
        role="group"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 10,
          minWidth: 0,
        }}
      >
        {STUDENT_TOPIC_PRESETS.map((preset) => {
          const isActive = normalizedActiveQuery === preset.query.trim().toLowerCase();
          const isSpacePreset = preset.id === 'space-nasa';
          return (
            <button
              aria-pressed={isActive}
              disabled={isLocalSearching}
              key={preset.id}
              onClick={() => runLiveSearch(preset.query)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 7,
                minHeight: 36,
                padding: '8px 16px',
                borderRadius: 999,
                border: isActive
                  ? isSpacePreset
                    ? '1px solid rgba(112, 161, 255, 0.65)'
                    : '1px solid rgba(124, 243, 215, 0.58)'
                  : '1px solid rgba(255, 255, 255, 0.14)',
                background: isActive
                  ? isSpacePreset
                    ? 'rgba(112, 161, 255, 0.22)'
                    : 'rgba(124, 243, 215, 0.16)'
                  : 'rgba(255, 255, 255, 0.05)',
                color: isActive ? (isSpacePreset ? '#dbe8ff' : '#d6fff4') : '#eef2f7',
                fontSize: 12.5,
                fontWeight: isActive ? 600 : 500,
                cursor: isLocalSearching ? 'not-allowed' : 'pointer',
                opacity: isLocalSearching && !isActive ? 0.65 : 1,
                transition: 'background 160ms ease, border-color 160ms ease, transform 160ms ease',
              }}
              type="button"
            >
              {isSpacePreset ? (
                <Telescope size={13} color={isActive ? '#dbe8ff' : '#a8c7ff'} />
              ) : (
                <Sparkles size={13} color={isActive ? '#d6fff4' : '#7cf3d7'} />
              )}
              <span>{preset.label}</span>
            </button>
          );
        })}
      </div>

      {/* Inline search form */}
      <form
        onSubmit={handleSubmit}
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          minWidth: 0,
        }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'stretch',
            gap: 10,
            minWidth: 0,
          }}
        >
          <div
            style={{
              position: 'relative',
              flex: '1 1 240px',
              minWidth: 0,
              display: 'flex',
              alignItems: 'center',
            }}
          >
            <Search
              size={15}
              color="rgba(124, 243, 215, 0.78)"
              style={{
                position: 'absolute',
                left: 14,
                pointerEvents: 'none',
              }}
            />
            <input
              aria-label="Search free open knowledge sources"
              onChange={(event) => setQueryInput(event.target.value)}
              placeholder="Search neuroscience, philosophy, James Webb, human body..."
              style={{
                width: '100%',
                minWidth: 0,
                minHeight: 40,
                boxSizing: 'border-box',
                padding: '9px 14px 9px 40px',
                borderRadius: 12,
                border: '1px solid rgba(124, 243, 215, 0.2)',
                background: 'rgba(6, 11, 22, 0.45)',
                color: '#f8fafc',
                fontSize: 13.5,
                outline: 'none',
              }}
              type="search"
              value={queryInput}
            />
          </div>

          <button
            disabled={isLocalSearching || !queryInput.trim()}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              minHeight: 40,
              padding: '9px 18px',
              borderRadius: 12,
              border: '1px solid rgba(124, 243, 215, 0.45)',
              background: 'rgba(124, 243, 215, 0.14)',
              color: '#e6fff8',
              fontSize: 13,
              fontWeight: 600,
              cursor: isLocalSearching || !queryInput.trim() ? 'not-allowed' : 'pointer',
              opacity: isLocalSearching || !queryInput.trim() ? 0.58 : 1,
              flexShrink: 0,
            }}
            type="submit"
          >
            {isLocalSearching ? (
              <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
            ) : (
              <Search size={14} />
            )}
            <span>{isLocalSearching ? 'Syncing…' : 'Search Live'}</span>
          </button>
        </div>

        <p
          style={{
            margin: 0,
            fontSize: 11,
            lineHeight: 1.45,
            color: 'rgba(238, 242, 247, 0.56)',
            overflowWrap: 'anywhere',
          }}
        >
          Zero-key open feeds: {FREE_SOURCE_LIST}
        </p>
      </form>

      {errorMessage ? (
        <div
          role="status"
          style={{
            padding: '10px 14px',
            borderRadius: 12,
            fontSize: 12.5,
            color: '#ffe1a8',
            background: 'rgba(255, 209, 102, 0.1)',
            border: '1px solid rgba(255, 209, 102, 0.28)',
          }}
        >
          {errorMessage}
        </div>
      ) : null}

      {/* Responsive live result card grid */}
      {results.length > 0 ? (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: 16,
            minWidth: 0,
            alignItems: 'stretch',
          }}
        >
          {results.map((item, idx) => (
            <ResultCard
              item={item}
              key={item?.id || item?.url || `${item?.source || 'src'}-${item?.title || idx}`}
            />
          ))}
        </div>
      ) : (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-start',
            gap: 8,
            padding: '22px 20px',
            borderRadius: 16,
            background: 'rgba(255, 255, 255, 0.03)',
            border: '1px dashed rgba(124, 243, 215, 0.22)',
            color: 'rgba(238, 242, 247, 0.68)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#7cf3d7', fontSize: 13, fontWeight: 600 }}>
            <Sparkles size={14} />
            <span>Ready to sync live research</span>
          </div>
          <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.55, maxWidth: '62ch' }}>
            Tap a topic chip above or run a search to pull open papers, books, summaries, and NASA imagery in real time. Execution steps stream straight to Run and space visuals sync to ZenSpace.
          </p>
        </div>
      )}
    </section>
  );
}

export default LiveResearchFeedCard;
