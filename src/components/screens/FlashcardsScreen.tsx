import { useMemo, useState } from "react";
import { Plus, RotateCcw, Trash2 } from "lucide-react";
import type { FlashcardItem } from "../../types/screens";

export type FsrsRating = "again" | "hard" | "good" | "easy";

export function computeNextFsrs(card: FlashcardItem, rating: FsrsRating): FlashcardItem {
  const prevEase = card.ease || 2.5;
  const prevDays = card.intervalDays ?? 0;
  const prevReps = card.reps ?? 0;
  const now = Date.now();

  let nextEase = prevEase;
  let nextDays = 0;
  let nextReps = prevReps;
  let intervalLabel = "10m";

  if (rating === "again") {
    nextEase = Math.max(1.3, prevEase - 0.2);
    nextDays = 0;
    nextReps = 0;
    intervalLabel = "10m";
    return {
      ...card,
      ease: Number(nextEase.toFixed(2)),
      intervalDays: nextDays,
      reps: nextReps,
      interval: intervalLabel,
      nextDueAt: new Date(now + 10 * 60 * 1000).toISOString(),
    };
  }

  if (rating === "hard") {
    nextEase = Math.max(1.3, prevEase - 0.15);
    nextDays = prevDays < 1 ? 1 : Math.max(1, Math.round(prevDays * 1.2));
    nextReps = prevReps + 1;
  } else if (rating === "good") {
    nextDays = prevReps === 0 ? 1 : prevReps === 1 ? 6 : Math.max(2, Math.round(prevDays * prevEase));
    nextReps = prevReps + 1;
  } else {
    nextEase = prevEase + 0.15;
    nextDays = prevReps === 0 ? 4 : Math.max(4, Math.round(prevDays * prevEase * 1.3));
    nextReps = prevReps + 1;
  }

  intervalLabel = nextDays === 1 ? "1d" : `${nextDays}d`;
  return {
    ...card,
    ease: Number(nextEase.toFixed(2)),
    intervalDays: nextDays,
    reps: nextReps,
    interval: intervalLabel,
    nextDueAt: new Date(now + nextDays * 24 * 60 * 60 * 1000).toISOString(),
  };
}

export function isCardDue(card: FlashcardItem): boolean {
  if (!card.nextDueAt) return true;
  return new Date(card.nextDueAt).getTime() <= Date.now();
}

interface FlashcardsScreenProps {
  cards: FlashcardItem[];
  onRateCard: (cardId: string, rating: FsrsRating) => void;
  onAddCard: (deck: string, front: string, back: string, sourceDocId?: string) => void;
  onDeleteCard: (cardId: string) => void;
  onOpenDoc: (id: string) => void;
}

export function FlashcardsScreen({
  cards,
  onRateCard,
  onAddCard,
  onDeleteCard,
  onOpenDoc,
}: FlashcardsScreenProps) {
  const [revealed, setRevealed] = useState(false);
  const [reviewAll, setReviewAll] = useState(false);
  const [practiceIdx, setPracticeIdx] = useState(0);
  const [showAdd, setShowAdd] = useState(false);
  const [deck, setDeck] = useState("General");
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");

  const queue = useMemo(
    () => (reviewAll ? cards : cards.filter(isCardDue)),
    [cards, reviewAll],
  );
  const card = reviewAll ? queue[practiceIdx] : queue[0];
  const dueCount = useMemo(() => cards.filter(isCardDue).length, [cards]);

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!front.trim() || !back.trim()) return;
    onAddCard(deck.trim() || "General", front.trim(), back.trim());
    setFront("");
    setBack("");
    setShowAdd(false);
  }

  function handleRate(rating: FsrsRating) {
    if (!card) return;
    onRateCard(card.id, rating);
    setRevealed(false);
    if (reviewAll) {
      setPracticeIdx((i) => i + 1);
    }
  }

  return (
    <div className="screen-scroll">
      <div className="screen-inner">
        <div className="screen-header">
          <div>
            <h1 className="screen-title">Flashcards &amp; FSRS Review</h1>
            <p className="screen-subtitle">
              Spaced repetition queue persisted locally in SQLite and linked to your notes.
            </p>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span className="ln-badge ln-badge--accent">
              {dueCount} due · {cards.length} total
            </span>
            <button
              type="button"
              className="ln-btn ln-btn--primary ln-btn--sm"
              onClick={() => setShowAdd((v) => !v)}
            >
              <Plus size={14} />
              <span>New card</span>
            </button>
          </div>
        </div>

        {showAdd ? (
          <form
            className="ln-card"
            onSubmit={handleAdd}
            style={{ display: "flex", flexDirection: "column", gap: 10 }}
          >
            <div style={{ display: "grid", gridTemplateColumns: "160px 1fr", gap: 8 }}>
              <input
                className="ln-input"
                placeholder="Subject / deck"
                value={deck}
                onChange={(e) => setDeck(e.target.value)}
              />
              <input
                className="ln-input"
                placeholder="Question (front)"
                value={front}
                onChange={(e) => setFront(e.target.value)}
                required
              />
            </div>
            <textarea
              className="ln-textarea"
              placeholder="Answer (back)"
              value={back}
              onChange={(e) => setBack(e.target.value)}
              style={{ minHeight: 72 }}
              required
            />
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button type="button" className="ln-btn ln-btn--ghost ln-btn--sm" onClick={() => setShowAdd(false)}>
                Cancel
              </button>
              <button type="submit" className="ln-btn ln-btn--primary ln-btn--sm">
                Save card
              </button>
            </div>
          </form>
        ) : null}

        {cards.length === 0 ? (
          <div className="ln-empty" style={{ minHeight: 240 }}>
            <h2 className="ln-card-title">No flashcards yet</h2>
            <p className="ln-card-desc">
              Click <strong>New card</strong> above, or select any line in the editor and click <strong>Flashcard</strong>.
            </p>
          </div>
        ) : !card ? (
          <div className="ln-empty" style={{ marginTop: 16, minHeight: 200 }}>
            <h2 className="ln-card-title">All caught up</h2>
            <p className="ln-card-desc">
              Every card is scheduled for future review based on your FSRS ratings.
            </p>
            <button type="button" className="ln-btn ln-btn--secondary" onClick={() => setReviewAll(true)}>
              <RotateCcw size={14} />
              <span>Practice all {cards.length} cards</span>
            </button>
          </div>
        ) : (
          <div className="flashcard-stage">
            <div
              className="ln-card flashcard-face"
              role="button"
              tabIndex={0}
              aria-label={revealed ? "Flashcard answer revealed. Click to hide." : "Click to reveal flashcard answer"}
              onClick={() => setRevealed((r) => !r)}
              onKeyDown={(e) => {
                if (e.key === " " || e.key === "Enter") {
                  e.preventDefault();
                  setRevealed((r) => !r);
                }
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span className="ln-badge">{card.deck}</span>
                <span className="ln-stat-label">Interval: {card.interval} · Ease: {card.ease.toFixed(2)}</span>
              </div>
              <h2 style={{ margin: 0, fontSize: 18, lineHeight: 1.5 }}>{card.front}</h2>
              {revealed ? (
                <p style={{ margin: 0, color: "var(--ln-color-text-secondary)", maxWidth: 520, lineHeight: 1.6 }}>
                  {card.back}
                </p>
              ) : (
                <span className="ln-stat-label">Click card to reveal answer</span>
              )}
            </div>

            {revealed ? (
              <div className="ln-grid-2" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 8 }}>
                {(["again", "hard", "good", "easy"] as FsrsRating[]).map((r) => {
                  const preview = computeNextFsrs(card, r);
                  return (
                    <button
                      key={r}
                      type="button"
                      className="ln-btn ln-btn--secondary"
                      style={{ flexDirection: "column", height: "auto", padding: "8px 6px", gap: 2 }}
                      onClick={() => handleRate(r)}
                    >
                      <span style={{ textTransform: "capitalize", fontWeight: 600 }}>{r}</span>
                      <span className="ln-stat-label">{preview.interval}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <button type="button" className="ln-btn ln-btn--primary" onClick={() => setRevealed(true)}>
                Reveal answer
              </button>
            )}

            <div style={{ display: "flex", justifyContent: "center", gap: 10 }}>
              {card.sourceDocId ? (
                <button
                  type="button"
                  className="ln-btn ln-btn--ghost ln-btn--sm"
                  onClick={() => onOpenDoc(card.sourceDocId!)}
                >
                  Open source note →
                </button>
              ) : null}
              <button
                type="button"
                className="ln-btn ln-btn--ghost ln-btn--sm"
                onClick={() => {
                  onDeleteCard(card.id);
                  setRevealed(false);
                }}
              >
                <Trash2 size={12} /> Delete card
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
