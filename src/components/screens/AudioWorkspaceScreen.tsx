import { useRef, useState } from "react";
import { AlertCircle, Mic, Pause, Play, Square } from "lucide-react";
import type { AudioRecording } from "../../data/sampleScreens";

interface AudioWorkspaceScreenProps {
  recordings: AudioRecording[];
  onOpenDoc: (id: string) => void;
  onToast: (message: string) => void;
}

export function AudioWorkspaceScreen({ recordings, onOpenDoc, onToast }: AudioWorkspaceScreenProps) {
  const [items, setItems] = useState<AudioRecording[]>(recordings);
  const [activeId, setActiveId] = useState(recordings[0]?.id ?? "");
  const [playing, setPlaying] = useState(false);
  const [activeSec, setActiveSec] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const active = items.find((r) => r.id === activeId) ?? items[0];

  async function toggleRecord() {
    if (isRecording) {
      recorderRef.current?.stop();
      setIsRecording(false);
      return;
    }
    setMicError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicError("Microphone API is unavailable in this environment.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const id = `rec-${Date.now()}`;
        const newRec: AudioRecording = {
          id,
          title: `Voice Note — ${new Date().toLocaleTimeString()}`,
          duration: "New",
          durationSec: 60,
          dateLabel: "Just now",
          transcript: [
            {
              time: "00:00",
              sec: 0,
              speaker: "You",
              text: "Captured locally. Edit this transcript or connect local whisper.cpp for auto-transcription.",
            },
          ],
        };
        setItems((prev) => [newRec, ...prev]);
        setActiveId(id);
        onToast("Recording saved in local session.");
      };
      recorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch (err) {
      setMicError(err instanceof Error ? err.message : "Microphone permission denied.");
    }
  }

  function editSegment(index: number, text: string) {
    setItems((prev) =>
      prev.map((rec) => {
        if (rec.id !== active?.id) return rec;
        const transcript = rec.transcript.map((seg, i) => (i === index ? { ...seg, text } : seg));
        return { ...rec, transcript };
      }),
    );
  }

  return (
    <div className="screen-scroll">
      <div className="screen-inner">
        <div className="screen-header">
          <div>
            <h1 className="screen-title">Audio Workspace</h1>
            <p className="screen-subtitle">Record locally, edit transcripts, and link audio to notes.</p>
          </div>
          <button
            type="button"
            className={`ln-btn ${isRecording ? "ln-btn--secondary" : "ln-btn--primary"}`}
            onClick={toggleRecord}
          >
            {isRecording ? <Square size={14} /> : <Mic size={14} />}
            <span>{isRecording ? "Stop recording" : "New recording"}</span>
          </button>
        </div>

        {micError ? (
          <div className="ln-notice">
            <AlertCircle size={15} />
            <span>{micError}</span>
          </div>
        ) : null}

        <div className="ln-grid-main">
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {active ? (
              <section className="ln-card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <h2 className="ln-card-title">{active.title}</h2>
                    <div className="ln-stat-label">{active.dateLabel} · {active.duration}</div>
                  </div>
                  {active.linkedDocId ? (
                    <button type="button" className="ln-btn ln-btn--secondary ln-btn--sm" onClick={() => onOpenDoc(active.linkedDocId!)}>
                      Open linked note
                    </button>
                  ) : null}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <button
                    type="button"
                    className="ln-btn ln-btn--primary ln-btn--icon"
                    aria-label={playing ? "Pause" : "Play"}
                    onClick={() => setPlaying((p) => !p)}
                  >
                    {playing ? <Pause size={15} /> : <Play size={15} />}
                  </button>
                  <input
                    type="range"
                    style={{ flex: 1 }}
                    min={0}
                    max={active.durationSec}
                    value={activeSec}
                    onChange={(e) => setActiveSec(Number(e.target.value))}
                  />
                  <span className="ln-stat-label" style={{ minWidth: 42, textAlign: "right" }}>
                    {Math.floor(activeSec / 60)}:{String(activeSec % 60).padStart(2, "0")}
                  </span>
                </div>
              </section>
            ) : null}

            <section className="ln-card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <h2 className="ln-card-title">Editable transcript</h2>
              {active?.transcript.map((seg, idx) => (
                <div key={`${active.id}-${idx}`} style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                  <button type="button" className="ln-badge" onClick={() => setActiveSec(seg.sec)}>
                    {seg.time}
                  </button>
                  <input
                    className="ln-input"
                    style={{ height: 30, fontSize: 12 }}
                    value={seg.text}
                    onChange={(e) => editSegment(idx, e.target.value)}
                  />
                </div>
              ))}
            </section>
          </div>

          <aside className="ln-card" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <h2 className="ln-card-title">Recordings ({items.length})</h2>
            {items.map((rec) => (
              <button
                key={rec.id}
                type="button"
                className={`ln-list-row${rec.id === active?.id ? " is-selected" : ""}`}
                onClick={() => {
                  setActiveId(rec.id);
                  setActiveSec(0);
                  setPlaying(false);
                }}
              >
                <span>{rec.title}</span>
                <span className="ln-stat-label">{rec.duration}</span>
              </button>
            ))}
          </aside>
        </div>
      </div>
    </div>
  );
}
