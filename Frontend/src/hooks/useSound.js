import { useCallback, useState } from "react";
import { isSoundEnabled, playSound, setSoundEnabled } from "@/lib/sound";

export function useSound() {
  const [enabled, setEnabled] = useState(() => isSoundEnabled());

  const toggle = useCallback(() => {
    setEnabled((prev) => {
      const next = !prev;
      setSoundEnabled(next);
      if (next) playSound("click");
      return next;
    });
  }, []);

  const play = useCallback((kind) => {
    playSound(kind);
  }, []);

  return { soundEnabled: enabled, toggleSound: toggle, playSound: play };
}
