/**
 * Browser download / file-picker helpers for save JSON (P6).
 * Kept separate from pure SaveExport parse/serialize.
 */

export function downloadTextFile(filename: string, text: string): void {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** Opens a file picker; resolves null if the user cancels. */
export function pickTextFile(
  accept = 'application/json,.json',
): Promise<string | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.style.display = 'none';
    const finish = (value: string | null): void => {
      input.remove();
      resolve(value);
    };
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) {
        finish(null);
        return;
      }
      void file.text().then(
        (text) => finish(text),
        () => finish(null),
      );
    });
    // Some browsers cancel without change — leave the input until GC via remove on next pick.
    document.body.appendChild(input);
    input.click();
  });
}
