import React, { useEffect, useRef, useState } from 'react';
import {
  Music,
  Pause,
  Play,
  Repeat,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  AmbientStringsEngine,
  DEFAULT_CLIP_END,
  DEFAULT_CLIP_START,
  formatTimestamp,
  parseTimestamp,
} from '../cosmos/soundtrack';

type AudioSourceMode = 'file' | 'ambient';

export function MusicPanel() {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<AudioSourceMode>('file');
  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(0.75);
  const [muted, setMuted] = useState(false);
  const [loopClip, setLoopClip] = useState(true);

  const [fileName, setFileName] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [trackDuration, setTrackDuration] = useState<number>(0);
  const [clipStart, setClipStart] = useState<number>(DEFAULT_CLIP_START);
  const [clipEnd, setClipEnd] = useState<number>(DEFAULT_CLIP_END);
  const [startInput, setStartInput] = useState(formatTimestamp(DEFAULT_CLIP_START));
  const [endInput, setEndInput] = useState(formatTimestamp(DEFAULT_CLIP_END));
  const [currentTime, setCurrentTime] = useState<number>(DEFAULT_CLIP_START);
  const [audioError, setAudioError] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const ambientRef = useRef<AmbientStringsEngine | null>(null);

  // Initialize ambient synth & clean up object URL on unmount
  useEffect(() => {
    ambientRef.current = new AmbientStringsEngine();
    return () => {
      ambientRef.current?.dispose();
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep effective volume synced
  const effectiveVolume = muted ? 0 : volume;

  useEffect(() => {
    ambientRef.current?.setVolume(effectiveVolume);
    if (audioRef.current) {
      audioRef.current.volume = effectiveVolume;
    }
  }, [effectiveVolume]);

  // Enforce 3:24 - 3:54 segment playback with smooth boundary fades
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || mode !== 'file' || !audioUrl) return;

    const handleTimeUpdate = () => {
      const t = audio.currentTime;
      setCurrentTime(t);

      // Gentle 1.0s fade-in and fade-out at clip edges
      const fadeSec = Math.min(1.0, Math.max(0.2, (clipEnd - clipStart) * 0.15));
      let fadeFactor = 1;
      if (t < clipStart + fadeSec) {
        fadeFactor = Math.max(0.05, (t - clipStart) / fadeSec);
      } else if (t > clipEnd - fadeSec) {
        fadeFactor = Math.max(0.05, (clipEnd - t) / fadeSec);
      }
      audio.volume = Math.max(0, Math.min(1, effectiveVolume * fadeFactor));

      if (t >= clipEnd) {
        if (loopClip) {
          audio.currentTime = clipStart;
          setCurrentTime(clipStart);
        } else {
          audio.pause();
          audio.currentTime = clipStart;
          setPlaying(false);
        }
      }
    };

    const handleLoadedMetadata = () => {
      const dur = audio.duration || 0;
      setTrackDuration(dur);
      if (dur > 0 && dur < clipStart + 1) {
        setAudioError(
          `This file is ${formatTimestamp(dur)} long (shorter than ${formatTimestamp(clipStart)}). Adjusted window to full track.`
        );
        setClipStart(0);
        setClipEnd(dur);
        setStartInput('0:00');
        setEndInput(formatTimestamp(dur));
        audio.currentTime = 0;
        setCurrentTime(0);
      } else {
        setAudioError(null);
        const clampedEnd = dur > 0 ? Math.min(clipEnd, dur) : clipEnd;
        if (clampedEnd !== clipEnd) {
          setClipEnd(clampedEnd);
          setEndInput(formatTimestamp(clampedEnd));
        }
        audio.currentTime = clipStart;
        setCurrentTime(clipStart);
      }
    };

    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    return () => {
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
    };
  }, [audioUrl, clipEnd, clipStart, effectiveVolume, loopClip, mode]);

  const stopAll = () => {
    ambientRef.current?.stop();
    if (audioRef.current) {
      audioRef.current.pause();
    }
    setPlaying(false);
  };

  const togglePlay = async () => {
    if (playing) {
      stopAll();
      return;
    }

    if (mode === 'file') {
      if (!audioUrl || !audioRef.current) {
        // If no file loaded yet, switch smoothly to built-in strings or prompt upload
        setOpen(true);
        return;
      }
      ambientRef.current?.stop();
      const audio = audioRef.current;
      if (audio.currentTime < clipStart || audio.currentTime >= clipEnd) {
        audio.currentTime = clipStart;
      }
      try {
        await audio.play();
        setPlaying(true);
        setAudioError(null);
      } catch {
        setAudioError('Click Play again to allow browser audio playback.');
      }
    } else {
      if (audioRef.current) audioRef.current.pause();
      ambientRef.current?.start(effectiveVolume);
      setPlaying(true);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (audioUrl) URL.revokeObjectURL(audioUrl);
    const nextUrl = URL.createObjectURL(file);
    setAudioUrl(nextUrl);
    setFileName(file.name);
    setMode('file');
    setClipStart(DEFAULT_CLIP_START);
    setClipEnd(DEFAULT_CLIP_END);
    setStartInput(formatTimestamp(DEFAULT_CLIP_START));
    setEndInput(formatTimestamp(DEFAULT_CLIP_END));
    setAudioError(null);
    ambientRef.current?.stop();

    // Auto-play the 3:24 - 3:54 segment as soon as loaded
    window.setTimeout(async () => {
      const audio = audioRef.current;
      if (!audio) return;
      try {
        await audio.play();
        setPlaying(true);
      } catch {
        setPlaying(false);
      }
    }, 120);
  };

  const switchMode = (nextMode: AudioSourceMode) => {
    if (nextMode === mode) return;
    stopAll();
    setMode(nextMode);
    if (nextMode === 'ambient') {
      ambientRef.current?.start(effectiveVolume);
      setPlaying(true);
    }
  };

  const applyClipRange = (newStartStr: string, newEndStr: string) => {
    const s = parseTimestamp(newStartStr);
    const e = parseTimestamp(newEndStr);
    if (s === null || e === null || e <= s) return;
    const maxEnd = trackDuration > 0 ? Math.min(e, trackDuration) : e;
    setClipStart(s);
    setClipEnd(maxEnd);
    setStartInput(formatTimestamp(s));
    setEndInput(formatTimestamp(maxEnd));
    if (audioRef.current) {
      audioRef.current.currentTime = s;
      setCurrentTime(s);
    }
  };

  const clipSpan = Math.max(1, clipEnd - clipStart);
  const clipProgress = Math.max(
    0,
    Math.min(1, (currentTime - clipStart) / clipSpan)
  );

  return (
    <div className="relative">
      {audioUrl && <audio ref={audioRef} src={audioUrl} preload="metadata" />}
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Compact Top Header Music Controls */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={togglePlay}
          className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-white/8 hover:bg-white/15 border border-white/12 rounded-lg backdrop-blur-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          title={
            mode === 'file' && !audioUrl
              ? 'Open soundtrack player (preset 3:24 – 3:54)'
              : playing
                ? 'Pause soundtrack'
                : 'Play soundtrack'
          }
        >
          {playing ? (
            <Pause className="w-3.5 h-3.5 text-amber-200" aria-hidden="true" />
          ) : (
            <Play className="w-3.5 h-3.5 text-amber-200" aria-hidden="true" />
          )}
          <span className="font-mono-tabular">
            {mode === 'file'
              ? `${formatTimestamp(clipStart)}–${formatTimestamp(clipEnd)}`
              : 'Cosmic Strings'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className={`p-2 text-xs rounded-lg border backdrop-blur-md transition-colors cursor-pointer ${
            open
              ? 'bg-amber-300/18 border-amber-200/30 text-amber-200'
              : 'bg-white/8 hover:bg-white/15 border-white/12 text-slate-200'
          }`}
          aria-label="Open soundtrack settings"
          title="Soundtrack settings"
        >
          <Music className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Expandable Soundtrack Popover */}
      {open && (
        <div className="absolute right-0 mt-2 w-80 bg-[#070914]/92 backdrop-blur-md border border-white/14 rounded-xl p-4 text-slate-100 shadow-2xl z-30">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-amber-100">
                Soundtrack · Pluto Projector
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Preset segment {formatTimestamp(clipStart)} – {formatTimestamp(clipEnd)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1 text-slate-400 hover:text-white rounded-md transition-colors cursor-pointer"
              aria-label="Close soundtrack panel"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Source Switcher */}
          <div className="mt-3 grid grid-cols-2 gap-1 p-1 bg-white/5 rounded-lg border border-white/8">
            <button
              type="button"
              onClick={() => switchMode('file')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'file'
                  ? 'bg-white/14 text-amber-200'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Audio File (3:24–3:54)
            </button>
            <button
              type="button"
              onClick={() => switchMode('ambient')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'ambient'
                  ? 'bg-white/14 text-amber-200'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Cosmic Strings
            </button>
          </div>

          {mode === 'file' ? (
            <div className="mt-3 space-y-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-100 bg-white/8 hover:bg-white/14 border border-white/12 rounded-lg transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-amber-200" aria-hidden="true" />
                <span className="truncate">
                  {fileName ? `Loaded: ${fileName}` : 'Load your MP3 / M4A / WAV file'}
                </span>
              </button>

              {!audioUrl && (
                <p className="text-[11px] leading-relaxed text-slate-400">
                  Copyrighted tracks can&apos;t be bundled directly—select your local audio file of{' '}
                  <span className="text-slate-200">Pluto Projector</span> to automatically play &amp; loop{' '}
                  <span className="font-mono-tabular text-amber-200">3:24 – 3:54</span>, or switch to{' '}
                  <span className="text-slate-200">Cosmic Strings</span>.
                </p>
              )}

              {audioError && (
                <p className="text-[11px] text-amber-300/90 leading-snug">{audioError}</p>
              )}

              {/* Clip Scrubber */}
              {audioUrl && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-mono-tabular text-slate-400">
                    <span>{formatTimestamp(currentTime)}</span>
                    <span>{formatTimestamp(clipEnd)}</span>
                  </div>
                  <input
                    type="range"
                    min={clipStart}
                    max={clipEnd}
                    step={0.1}
                    value={Math.max(clipStart, Math.min(clipEnd, currentTime))}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setCurrentTime(val);
                      if (audioRef.current) audioRef.current.currentTime = val;
                    }}
                    aria-label="Seek within clip"
                    className="w-full accent-amber-300 cursor-pointer"
                  />
                  <div className="h-0.5 w-full bg-white/10 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-amber-300/70 transition-all duration-150"
                      style={{ width: `${clipProgress * 100}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Start / End Timestamps + Loop */}
              <div className="grid grid-cols-3 gap-2 items-end pt-1">
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">Start</label>
                  <input
                    type="text"
                    value={startInput}
                    onChange={(e) => setStartInput(e.target.value)}
                    onBlur={() => applyClipRange(startInput, endInput)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') applyClipRange(startInput, endInput);
                    }}
                    className="w-full px-2 py-1 text-xs font-mono-tabular bg-white/6 border border-white/12 rounded-md text-slate-100 focus:outline-none focus:border-amber-300/60"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">End</label>
                  <input
                    type="text"
                    value={endInput}
                    onChange={(e) => setEndInput(e.target.value)}
                    onBlur={() => applyClipRange(startInput, endInput)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') applyClipRange(startInput, endInput);
                    }}
                    className="w-full px-2 py-1 text-xs font-mono-tabular bg-white/6 border border-white/12 rounded-md text-slate-100 focus:outline-none focus:border-amber-300/60"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setLoopClip((v) => !v)}
                  className={`flex items-center justify-center gap-1 px-2 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                    loopClip
                      ? 'bg-amber-300/18 border-amber-300/35 text-amber-200'
                      : 'bg-white/6 border-white/10 text-slate-400 hover:text-white'
                  }`}
                  title="Loop segment"
                >
                  <Repeat className="w-3 h-3" aria-hidden="true" />
                  <span>Loop</span>
                </button>
              </div>
            </div>
          ) : (
            <p className="mt-3 text-[11px] leading-relaxed text-slate-300">
              Synthesized warm orchestral string swell playing in real time via Web Audio. Click Play above to listen while exploring the galaxy and solar system.
            </p>
          )}

          {/* Playback & Volume Footer */}
          <div className="mt-3 pt-3 border-t border-white/10 flex items-center gap-2">
            <button
              type="button"
              onClick={togglePlay}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-amber-300/20 hover:bg-amber-300/30 text-amber-100 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {playing ? (
                <Pause className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{playing ? 'Pause' : 'Play'}</span>
            </button>

            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              className="p-1.5 text-slate-300 hover:text-white rounded-md transition-colors cursor-pointer"
              aria-label={muted ? 'Unmute' : 'Mute'}
            >
              {muted || volume === 0 ? (
                <VolumeX className="w-3.5 h-3.5" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" />
              )}
            </button>

            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={muted ? 0 : volume}
              onChange={(e) => {
                setMuted(false);
                setVolume(Number(e.target.value));
              }}
              aria-label="Volume"
              className="flex-1 accent-amber-300 cursor-pointer"
            />
          </div>
        </div>
      )}
    </div>
  );
}
