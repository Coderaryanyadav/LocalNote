import { useState } from "react";
import { RotateCcw } from "lucide-react";
import type { FlashcardItem } from "../../data/sampleScreens";

interface FlashcardsScreenProps {
  cards: FlashcardItem[];
  onOpenDoc: (id: string) => void;
  onCompleteCount: (remaining: number) => void;
}

export function FlashcardsScreen({ cards, onOpenDoc, onCompleteCount }: FlashcardsScreenProps) {
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);

  const card = cards[index];
  const progress = Math.round((Math.min(index, cards.length) / Math.max(cards.length, 1)) * 100);

  function rate() {
    const next = index + 1;
    setIndex(next);
    setRevealed(false);
    onCompleteCount(Math.max(0, cards.length - next));
  }

  function restart() {
    setIndex(0);
    setRevealed(false);
    onCompleteCount(cards.length);
  }

  return (
    <div className="screen-scroll">
      <div className="screen-inner">
        <div className="screen-header">
          <div>
            <h1 className="screen-title">Flashcards &amp; FSRS Review</h1>
            <p className="screen-subtitle">Spaced repetition queue linked directly to your notes.</p>
          </div>
          <span className="ln-badge ln-badge--accent">
            {Math.min(index, cards.length)} / {cards.length} reviewed
          </span>
        </div>

        <div className="ln-progress">
          <div className="ln-progress-bar" style={{ width: `${progress}%` }} />
        </div>

        {!card ? (
          <div className="ln-empty" style={{ marginTop: 24 }}>
            <h2 className="ln-card-title">Session complete</h2>
            <p className="ln-card-desc">All sample flashcards in this deck have been reviewed.</p>
            <button type="button" className="ln-btn ln-btn--primary" onClick={restart}>
              <RotateCcw size={14} />
              <span>Restart sample deck</span>
            </button>
          </div>
        ) : (
          <div className="flashcard-stage">
            <div className="ln-card flashcard-face" onClick={() => setRevealed((r) => !r)}>
              <span className="ln-badge">{card.deck}</span>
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
                {(["Again", "Hard", "Good", "Easy"] as const).map((label) => (
                  <button key={label} type="button" className="ln-btn ln-btn--secondary" onClick={rate}>
                    {label}
                  </button>
                ))}
              </div>
            ) : (
              <button type="button" className="ln-btn ln-btn--primary" onClick={() => setRevealed(true)}>
                Reveal answer
              </button>
            )}

            {card.sourceDocId ? (
              <button type="button" className="ln-btn ln-btn--ghost ln-btn--sm" style={{ alignSelf: "center" }} onClick={() => onOpenDoc(card.sourceDocId!)}>
                Open source note →
              </button>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
