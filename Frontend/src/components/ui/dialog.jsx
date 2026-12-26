import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { AlertDialog as BaseAlertDialog } from "@base-ui/react/alert-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

const Dialog = BaseDialog.Root;
const DialogTrigger = BaseDialog.Trigger;
const DialogClose = BaseDialog.Close;

function DialogContent({ className, children, title, description, showClose = true, ...props }) {
  return (
    <BaseDialog.Portal>
      <BaseDialog.Backdrop className="fixed inset-0 z-[90] bg-backdrop transition-opacity duration-150 data-[starting-style]:opacity-0 data-[ending-style]:opacity-0" />
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
        <BaseDialog.Popup
          className={cn(
            "relative w-full max-w-md rounded-[12px] border-[3px] border-frame bg-paper p-5 text-ink shadow-toy-lg outline-none transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[starting-style]:translate-y-2 data-[ending-style]:scale-95 data-[ending-style]:opacity-0",
            className
          )}
          {...props}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              {title && (
                <BaseDialog.Title className="font-display text-2xl font-bold leading-tight text-ink">
                  {title}
                </BaseDialog.Title>
              )}
              {description && (
                <BaseDialog.Description className="mt-1.5 text-sm font-semibold text-ink-muted">
                  {description}
                </BaseDialog.Description>
              )}
            </div>
            {showClose && (
              <BaseDialog.Close
                aria-label="Close dialog"
                className="inline-flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-[10px] border-[3px] border-frame bg-paper-warm text-ink shadow-toy-xs toy-pressable"
              >
                <X className="h-5 w-5" strokeWidth={2.75} />
              </BaseDialog.Close>
            )}
          </div>
          <div className="mt-4">{children}</div>
        </BaseDialog.Popup>
      </div>
    </BaseDialog.Portal>
  );
}

const AlertDialog = BaseAlertDialog.Root;
const AlertDialogTrigger = BaseAlertDialog.Trigger;
const AlertDialogClose = BaseAlertDialog.Close;

function AlertDialogContent({ className, title, description, children, ...props }) {
  return (
    <BaseAlertDialog.Portal>
      <BaseAlertDialog.Backdrop className="fixed inset-0 z-[90] bg-backdrop transition-opacity duration-150 data-[starting-style]:opacity-0 data-[ending-style]:opacity-0" />
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
        <BaseAlertDialog.Popup
          className={cn(
            "relative w-full max-w-sm rounded-[12px] border-[3px] border-frame bg-paper p-5 text-ink shadow-toy-lg outline-none transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[starting-style]:translate-y-2 data-[ending-style]:scale-95 data-[ending-style]:opacity-0",
            className
          )}
          {...props}
        >
          {title && (
            <BaseAlertDialog.Title className="font-display text-2xl font-bold leading-tight text-ink">
              {title}
            </BaseAlertDialog.Title>
          )}
          {description && (
            <BaseAlertDialog.Description className="mt-2 text-sm font-semibold leading-relaxed text-ink-muted">
              {description}
            </BaseAlertDialog.Description>
          )}
          <div className="mt-5 flex flex-wrap items-center justify-end gap-3">{children}</div>
        </BaseAlertDialog.Popup>
      </div>
    </BaseAlertDialog.Portal>
  );
}

export {
  Dialog,
  DialogTrigger,
  DialogClose,
  DialogContent,
  AlertDialog,
  AlertDialogTrigger,
  AlertDialogClose,
  AlertDialogContent,
};
