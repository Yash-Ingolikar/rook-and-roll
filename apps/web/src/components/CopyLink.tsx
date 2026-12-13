/** A link in a read-only box with Copy and (where the device has it) Share buttons. */
import { useState } from 'react';
import { Button } from './game/ui';

export function CopyLink({ url, label, shareTitle }: { url: string; label: string; shareTitle: string }) {
  const [copied, setCopied] = useState(false);
  const canShare = typeof navigator !== 'undefined' && 'share' in navigator;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked: the link is selectable in the box.
    }
  };
  return (
    <div className="flex gap-2">
      <input
        readOnly
        value={url}
        onFocus={(e) => e.currentTarget.select()}
        aria-label={label}
        className="min-w-0 flex-1 rounded-lg border border-stone-300 bg-stone-50 px-2 py-1.5 font-mono text-sm"
      />
      <Button onClick={copy}>{copied ? 'Copied' : 'Copy'}</Button>
      {canShare && (
        <Button variant="light" onClick={() => void navigator.share({ title: shareTitle, url }).catch(() => {})}>
          Share
        </Button>
      )}
    </div>
  );
}
