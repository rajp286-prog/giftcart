import { useLayoutEffect, useRef, type ReactNode } from 'react';

export function Drawer({ label, onDismiss, children }: {
  label: string;
  onDismiss: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const element = dialog.current!;
    const trigger = document.activeElement;
    element.showModal();
    return () => {
      element.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) {
        trigger.focus({ preventScroll: true });
      }
    };
  }, []);

  return (
    <dialog ref={dialog} className="drawer" aria-label={label} onCancel={event => {
      event.preventDefault();
      onDismiss();
    }}>
      {children}
    </dialog>
  );
}
