import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCheck, Loader2, MessageSquareReply } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/use-toast';
import { qaAPI } from '@/services/api';

function errText(e: unknown, fallback: string) {
  return (e as { response?: { data?: { error?: string } } })?.response?.data?.error || fallback;
}

// A person's own decision on a posted finding (QA_FINDING_DECISIONS_PLAN D1):
// resolve its thread or reply on it, whatever the agent's verdict. Both go
// to the MR under the person's own name; the composer is the confirmation.
export function FindingActions({ reviewId, findingId, verificationId, draft, onDone }: {
  reviewId: string;
  findingId: string;
  /** The fix check the action is taken from: its row is marked as sent. */
  verificationId?: string;
  /** Prefill for a reply (the agent's evidence). */
  draft?: string;
  onDone: () => void;
}) {
  const { t } = useTranslation('qa');
  const { toast } = useToast();
  const [mode, setMode] = useState<'resolve' | 'reply' | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const open = (m: 'resolve' | 'reply') => {
    setMode(m);
    setText(m === 'reply' ? draft ?? '' : '');
  };
  const send = async () => {
    if (!mode) return;
    setBusy(true);
    try {
      await qaAPI.findingThread(reviewId, findingId, { action: mode, body: text.trim() || undefined, verificationId });
      toast({ title: mode === 'resolve' ? t('threads.actions.resolved') : t('threads.actions.replied') });
      setMode(null);
      onDone();
    } catch (e) {
      toast({ title: errText(e, t('threads.actions.failed')), variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  if (!mode) {
    return (
      <div className="mt-2 flex flex-wrap gap-1.5">
        <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={() => open('resolve')}>
          <CheckCheck className="h-3 w-3" />{t('threads.actions.resolve')}
        </Button>
        <Button size="sm" variant="ghost" className="h-7 gap-1 text-xs" onClick={() => open('reply')}>
          <MessageSquareReply className="h-3 w-3" />{t('threads.actions.reply')}
        </Button>
      </div>
    );
  }
  const label = mode === 'resolve' ? t('threads.actions.notePlaceholder') : t('threads.actions.replyPlaceholder');
  return (
    <div className="mt-2 space-y-1.5 rounded-md border bg-background/80 p-2">
      <Textarea rows={3} autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder={label} aria-label={label} className="text-xs" />
      <div className="flex flex-wrap items-center gap-1.5">
        <Button size="sm" className="h-7 gap-1 text-xs" disabled={busy || (mode === 'reply' && !text.trim())} onClick={() => void send()}>
          {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : mode === 'resolve' ? <CheckCheck className="h-3 w-3" /> : <MessageSquareReply className="h-3 w-3" />}
          {mode === 'resolve' ? t('threads.actions.resolveThread') : t('threads.actions.sendReply')}
        </Button>
        <Button size="sm" variant="ghost" className="h-7 text-xs" disabled={busy} onClick={() => setMode(null)}>{t('settings.links.cancel')}</Button>
        <span className="text-[11px] text-muted-foreground">{t('threads.actions.underYourName')}</span>
      </div>
    </div>
  );
}
