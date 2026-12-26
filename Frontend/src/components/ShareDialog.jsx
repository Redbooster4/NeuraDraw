import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, Link2 } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export function ShareDialog({ open, onOpenChange, roomId, roomName, onCopied }) {
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const shareUrl =
    typeof window !== "undefined" ? `${window.location.origin}/room/${roomId}` : `/room/${roomId}`;

  useEffect(() => {
    if (!open || !roomId) return undefined;
    let active = true;
    QRCode.toDataURL(shareUrl, {
      width: 220,
      margin: 2,
      color: { dark: "#1B1B1F", light: "#FFFFFF" },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl("");
      });
    return () => {
      active = false;
    };
  }, [open, roomId, shareUrl]);

  const copyText = async (value, kind) => {
    try {
      await navigator.clipboard.writeText(value);
      if (kind === "link") {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 1600);
      } else {
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 1600);
      }
      onCopied?.(kind === "link" ? "Invite link copied" : `Copied ${roomId}`);
    } catch {
      onCopied?.("Could not copy automatically — select and copy it manually.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Invite friends"
        description={roomName ? `Scan to jump straight into "${roomName}".` : "Scan with a phone camera to join this room."}
      >
        <div className="flex flex-col items-center gap-4">
          <div className="flex h-[210px] w-[210px] items-center justify-center rounded-[12px] border-[3px] border-frame bg-canvas-paper p-2 shadow-toy-sm">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`QR code to join room ${roomId}`}
                className="h-full w-full rounded-[6px]"
              />
            ) : (
              <span className="font-display text-sm font-semibold text-[#4A4A55]">
                Generating QR…
              </span>
            )}
          </div>

          <div className="flex w-full flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2 rounded-[10px] border-[2.5px] border-frame bg-paper-warm px-3 py-2">
              <span className="truncate font-mono text-xs font-bold text-ink">{shareUrl}</span>
              <Button
                variant="sun"
                size="sm"
                onClick={() => copyText(shareUrl, "link")}
                className="min-h-[38px] px-3 text-xs"
              >
                {copiedLink ? (
                  <Check className="h-4 w-4" strokeWidth={2.75} />
                ) : (
                  <Link2 className="h-4 w-4" strokeWidth={2.6} />
                )}
                <span>{copiedLink ? "Copied" : "Copy link"}</span>
              </Button>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-[10px] border-[2.5px] border-frame bg-paper-warm px-3 py-2">
              <span className="font-mono text-base font-bold tracking-widest text-ink">
                {roomId}
              </span>
              <Button
                variant="paper"
                size="sm"
                onClick={() => copyText(roomId, "code")}
                className="min-h-[38px] px-3 text-xs"
              >
                {copiedCode ? (
                  <Check className="h-4 w-4" strokeWidth={2.75} />
                ) : (
                  <Copy className="h-4 w-4" strokeWidth={2.5} />
                )}
                <span>{copiedCode ? "Copied" : "Copy code"}</span>
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
