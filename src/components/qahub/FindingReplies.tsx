import { useTranslation } from 'react-i18next';
import { MessageSquare, MessageSquareReply } from 'lucide-react';
import { MarkdownView } from '@/components/notes/MarkdownView';
import { cn } from '@/lib/utils';
import type { QAFindingThread, QAThreadNote } from '@/types';
import { useAge } from './qaRadarUtil';

const sameUser = (a?: string, b?: string) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

/** One comment someone wrote on the MR. */
export function ThreadNote({ n, author }: { n: QAThreadNote; author?: string }) {
  const { t } = useTranslation('qa');
  const age = useAge();
  return (
    <div className="rounded border bg-background/70 p-2">
      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
        <span className="font-medium text-foreground">{n.author || n.username}</span>
        {sameUser(n.username, author) && <span className="rounded bg-muted px-1 text-[10px]">{t('threads.authorTag')}</span>}
        <span>· {age(n.at)}</span>
      </div>
      <MarkdownView markdown={n.body} className="md-compact mt-1 text-xs" />
    </div>
  );
}

/** What people replied on a posted finding's thread (system notes left out). */
export function FindingReplies({ thread, author, className }: { thread?: QAFindingThread; author?: string; className?: string }) {
  const { t } = useTranslation('qa');
  if (!thread || thread.replies.length === 0) return null;
  return (
    <div className={cn('mt-2 space-y-1.5 rounded-md border border-indigo-500/25 bg-indigo-500/5 p-2', className)}>
      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
        <MessageSquareReply className="h-3 w-3" />
        {t('threads.replies', { count: thread.replies.length })}
        {thread.authorReplied && (
          <span className="rounded border border-indigo-500/40 bg-indigo-500/10 px-1 text-[10px] uppercase" title={t('threads.authorRepliedHint')}>{t('threads.authorReplied')}</span>
        )}
      </div>
      {thread.replies.map((n) => <ThreadNote key={n.id} n={n} author={author} />)}
    </div>
  );
}

/** The MR's comments outside any finding thread, since PatchMan first posted. */
export function GeneralComments({ notes, author }: { notes: QAThreadNote[]; author?: string }) {
  const { t } = useTranslation('qa');
  if (notes.length === 0) return null;
  return (
    <details className="rounded-lg border bg-muted/10 p-3 text-xs" open>
      <summary className="flex cursor-pointer items-center gap-1.5 font-medium"><MessageSquare className="h-3.5 w-3.5" />{t('threads.general', { count: notes.length })}</summary>
      <p className="mt-1 text-[11px] text-muted-foreground">{t('threads.generalHint')}</p>
      <div className="mt-2 space-y-1.5">
        {notes.map((n) => <ThreadNote key={n.id} n={n} author={author} />)}
      </div>
    </details>
  );
}
