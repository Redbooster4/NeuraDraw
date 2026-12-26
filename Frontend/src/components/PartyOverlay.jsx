import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Award, Clock, Crown, Gamepad2, Send, Square, Trophy, X } from "lucide-react";
import { SPRING_BOUNCY } from "@/lib/motion";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

function useCountdown(endsAt) {
  const [remaining, setRemaining] = useState(0);
  useEffect(() => {
    if (!endsAt) {
      setRemaining(0);
      return undefined;
    }
    const update = () => {
      setRemaining(Math.max(0, Math.ceil((endsAt - Date.now()) / 1000)));
    };
    update();
    const id = setInterval(update, 250);
    return () => clearInterval(id);
  }, [endsAt]);
  return remaining;
}

export function PartyHud({ party, secretWord, isDrawer, isHost, onStopParty }) {
  const secondsLeft = useCountdown(party?.endsAt);
  if (!party || party.mode !== "party") return null;

  const urgent = party.phase === "drawing" && secondsLeft <= 10;

  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-[12px] border-[3px] border-frame bg-paper px-3 py-1.5 shadow-toy-xs">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="tangerine">
          <Gamepad2 className="h-3.5 w-3.5" strokeWidth={2.5} />
          Round {party.round}/{party.totalRounds}
        </Badge>
        <Badge variant={urgent ? "tomato" : "paper"} className="font-mono tabular-nums">
          <Clock className="h-3.5 w-3.5" strokeWidth={2.5} />
          {secondsLeft}s
        </Badge>
      </div>

      <div className="flex items-center gap-2">
        {party.phase === "choosing" && (
          <span className="font-display text-sm font-bold text-ink">
            {isDrawer ? "Pick a word to draw!" : `${party.drawerName} is picking a word…`}
          </span>
        )}
        {party.phase === "drawing" && (
          <span className="inline-flex items-center gap-2 font-display text-sm font-bold text-ink">
            <span className="hidden sm:inline text-ink-muted">
              {isDrawer ? "Draw:" : `${party.drawerName} draws:`}
            </span>
            <span
              className={cn(
                "rounded-[8px] border-2 border-frame px-2.5 py-0.5 font-mono text-sm font-bold tracking-widest",
                isDrawer ? "bg-sun text-on-accent" : "bg-paper-warm text-ink"
              )}
            >
              {isDrawer ? secretWord || "…" : party.wordHint}
            </span>
          </span>
        )}
        {party.phase === "round_end" && (
          <span className="font-display text-sm font-bold text-ink">
            Word: <span className="rounded-[6px] bg-leaf px-1.5 py-0.5 text-on-accent">{party.revealedWord}</span>
          </span>
        )}
      </div>

      {isHost && (
        <Button
          variant="paper"
          size="sm"
          onClick={onStopParty}
          className="min-h-[34px] px-2.5 text-xs"
        >
          <Square className="h-3.5 w-3.5" strokeWidth={2.5} />
          <span>End</span>
        </Button>
      )}
    </div>
  );
}

export function PartyStartDialog({ open, onOpenChange, onStart }) {
  const [rounds, setRounds] = useState(3);
  const [roundSeconds, setRoundSeconds] = useState(60);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Start Party Mode"
        description="Take turns drawing QuickDraw words while friends and The Guesser race to spot them."
      >
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label>Rounds</Label>
            <div className="grid grid-cols-4 gap-2">
              {[1, 2, 3, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRounds(n)}
                  className={cn(
                    "min-h-[44px] cursor-pointer rounded-[10px] border-[2.5px] border-frame font-display text-base font-bold",
                    rounds === n ? "bg-sun text-on-accent shadow-toy-xs" : "bg-paper-warm text-ink"
                  )}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Seconds per turn</Label>
            <div className="grid grid-cols-3 gap-2">
              {[45, 60, 90].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setRoundSeconds(s)}
                  className={cn(
                    "min-h-[44px] cursor-pointer rounded-[10px] border-[2.5px] border-frame font-mono text-sm font-bold",
                    roundSeconds === s ? "bg-ocean text-on-ocean shadow-toy-xs" : "bg-paper-warm text-ink"
                  )}
                >
                  {s}s
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button variant="paper" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              variant="sun"
              onClick={() => {
                onStart({ rounds, roundSeconds });
                onOpenChange(false);
              }}
            >
              <Gamepad2 className="h-4 w-4" strokeWidth={2.6} />
              Start game
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function WordPickerDialog({ choices = [], onChoose }) {
  return (
    <Dialog open={choices.length > 0} onOpenChange={() => {}}>
      <DialogContent
        title="Pick a word to draw"
        description="Only you see this choice. The Guesser and your friends will try to guess it!"
        showClose={false}
      >
        <div className="grid gap-2.5 sm:grid-cols-3">
          {choices.map((word) => (
            <motion.button
              key={word}
              type="button"
              whileHover={{ y: -2, scale: 1.03 }}
              whileTap={{ scale: 0.94 }}
              transition={SPRING_BOUNCY}
              onClick={() => onChoose(word)}
              className="min-h-[60px] cursor-pointer rounded-[12px] border-[3px] border-frame bg-sun px-3 py-3 font-display text-lg font-bold capitalize text-on-accent shadow-toy-sm hover:bg-sun-press"
            >
              {word}
            </motion.button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function PartyPodiumDialog({ party, isHost, onPlayAgain, onBackToFree, onWatchReplay }) {
  const open = party?.mode === "party" && party?.phase === "game_over";
  const scores = party?.scores || [];

  return (
    <Dialog open={open} onOpenChange={() => {}}>
      <DialogContent
        title="Match finished"
        description="Final scores from this session."
        showClose={false}
      >
        <div className="flex flex-col gap-4">
          <ul className="flex flex-col gap-2">
            {scores.map((entry, idx) => (
              <li
                key={entry.id}
                className={cn(
                  "flex items-center justify-between gap-3 rounded-[10px] border-[2.5px] border-frame px-3.5 py-2.5",
                  idx === 0 ? "bg-sun text-on-accent shadow-toy-xs" : "bg-paper-warm text-ink"
                )}
              >
                <span className="inline-flex min-w-0 items-center gap-2 font-display text-base font-bold">
                  {idx === 0 ? (
                    <Crown className="h-5 w-5 shrink-0" strokeWidth={2.5} />
                  ) : idx === 1 ? (
                    <Trophy className="h-4 w-4 shrink-0" strokeWidth={2.5} />
                  ) : (
                    <Award className="h-4 w-4 shrink-0" strokeWidth={2.5} />
                  )}
                  <span className="truncate">{entry.name}</span>
                </span>
                <span className="font-mono text-sm font-bold tabular-nums">{entry.score} pts</span>
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button variant="paper" onClick={onWatchReplay}>
              Replay
            </Button>
            {isHost && (
              <>
                <Button variant="paper" onClick={onBackToFree}>
                  Free Draw
                </Button>
                <Button variant="sun" onClick={onPlayAgain}>
                  Play again
                </Button>
              </>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function RoomChatPanel({
  open,
  onClose,
  messages = [],
  hint = "",
  scores = [],
  isParty = false,
  onSend,
}) {
  const [draft, setDraft] = useState("");
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, open]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!draft.trim()) return;
    onSend(draft);
    setDraft("");
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 24 }}
          transition={SPRING_BOUNCY}
          aria-label="Room chat and guesses"
          className="flex h-full w-[min(92vw,290px)] shrink-0 flex-col overflow-hidden rounded-[14px] border-[3px] border-frame bg-paper shadow-toy-md"
        >
          <div className="flex items-center justify-between border-b-[2.5px] border-frame bg-paper-warm px-3 py-2">
            <span className="font-display text-base font-bold text-ink">
              {isParty ? "Guesses & Chat" : "Room Chat"}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close chat"
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[8px] border-2 border-frame bg-paper text-ink hover:bg-paper-edge"
            >
              <X className="h-4 w-4" strokeWidth={2.75} />
            </button>
          </div>

          {isParty && scores.length > 0 && (
            <div className="flex flex-wrap gap-1.5 border-b-2 border-paper-edge bg-paper-warm/70 px-3 py-2">
              {scores.slice(0, 5).map((s) => (
                <span
                  key={s.id}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-[6px] border-2 border-frame px-1.5 py-0.5 text-[11px] font-bold",
                    s.id === "__guesser__" ? "bg-tangerine text-on-accent" : "bg-paper text-ink"
                  )}
                >
                  <span className="max-w-[70px] truncate">{s.name}</span>
                  <span className="font-mono tabular-nums">{s.score}</span>
                </span>
              ))}
            </div>
          )}

          <div className="flex flex-1 flex-col gap-1.5 overflow-y-auto p-3">
            {messages.length === 0 ? (
              <p className="py-6 text-center text-xs font-bold text-ink-muted">
                {isParty ? "Type guesses here when someone draws." : "Say hi to the table."}
              </p>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={cn(
                    "rounded-[8px] px-2.5 py-1.5 text-xs font-bold leading-snug",
                    msg.system && msg.tone === "success" && "border-2 border-frame bg-leaf text-on-accent",
                    msg.system && msg.tone === "ai" && "border-2 border-frame bg-tangerine text-on-accent",
                    msg.system && msg.tone === "info" && "bg-paper-edge text-ink",
                    !msg.system && "bg-paper-warm text-ink"
                  )}
                >
                  {!msg.system && (
                    <span className="mr-1 font-display text-ocean-ink">{msg.username}:</span>
                  )}
                  <span>{msg.text}</span>
                </div>
              ))
            )}
            <div ref={endRef} />
          </div>

          {hint && (
            <p className="border-t-2 border-frame bg-sun px-3 py-1.5 text-xs font-bold text-on-accent">
              {hint}
            </p>
          )}

          <form onSubmit={handleSubmit} className="flex items-center gap-2 border-t-[2.5px] border-frame p-2">
            <Input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={160}
              placeholder={isParty ? "Type your guess…" : "Write a message…"}
              className="min-h-[42px] px-3 py-1.5 text-sm"
            />
            <Button type="submit" variant="sun" size="icon" aria-label="Send message">
              <Send className="h-4 w-4" strokeWidth={2.6} />
            </Button>
          </form>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
