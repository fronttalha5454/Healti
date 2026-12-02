import { X } from 'lucide-react';
import { useEffect, useRef, type FormEvent, type ReactNode } from 'react';

interface DialogProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  /** When set, the body is a <form> and Enter submits. */
  onSubmit?: () => void;
  wide?: boolean;
}

/** Native <dialog>: focus trap, Escape and backdrop come from the browser. */
export function Dialog({ open, title, onClose, children, footer, onSubmit, wide }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  const body = (
    <>
      <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
        <h2 className="text-[22px]">{title}</h2>
        <button type="button" onClick={onClose} className="rounded p-1 text-muted hover:text-ink" aria-label="Kapat">
          <X size={18} />
        </button>
      </div>
      <div className="max-h-[70vh] overflow-y-auto px-6 py-5">{children}</div>
      {footer ? <div className="flex justify-end gap-2 border-t border-line bg-desk/60 px-6 py-3">{footer}</div> : null}
    </>
  );

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className={`m-auto w-[calc(100%-2rem)] ${wide ? 'max-w-3xl' : 'max-w-lg'} rounded-[var(--radius-sheet)] border-0 bg-paper p-0 text-graphite shadow-2xl`}
    >
      {open ? (
        onSubmit ? (
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              onSubmit();
            }}
          >
            {body}
          </form>
        ) : (
          body
        )
      ) : null}
    </dialog>
  );
}
