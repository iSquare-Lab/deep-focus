/**
 * Modal dialogs. Focus goes back to whatever opened the dialog when it closes; when it was opened
 * from the keyboard with nothing focused, it goes to `fallback` rather than staying on a button
 * inside the now hidden dialog.
 */
export function setUpDialog(dialog: HTMLDialogElement, fallback: HTMLElement): () => void {
  let opener: HTMLElement | null = null;

  for (const button of dialog.querySelectorAll<HTMLButtonElement>('[data-close]')) {
    button.addEventListener('click', () => dialog.close());
  }

  dialog.addEventListener('close', () => {
    const target = opener && opener !== document.body && opener.isConnected ? opener : fallback;
    opener = null;
    target.focus();
  });

  return () => {
    if (dialog.open) return;
    opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.showModal();
  };
}
