import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bot, Loader2, RefreshCw, Terminal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { cn } from '@/lib/utils';
import { qaAPI } from '@/services/api';
import { useGitConnectionStore } from '@/stores/gitConnectionStore';
import type { QAMRRef, QAQueueItem, QAReview } from '@/types';
import { MRDrawer, ReviewChip } from './RadarSection';
import { AgentRunCard } from './AgentRun';
import { QUEUE_TOOLS, queuePrompt } from './agentLaunch';
import type { QAAutoRun } from './ReviewPanel';
import { useQAScopeStore } from '@/stores/qaScopeStore';
import { mrLabel, useAge } from './qaRadarUtil';

// AI reviews (CR_QA_RFC P1): the review queue (MRs with no review at their
// head) and recent reviews. Agents run on your machine; nothing is posted
// until a person approves it in the MR panel.
export function ReviewsSection() {
  const { t } = useTranslation('qa');
  const { toast } = useToast();
  const age = useAge();
  const [queue, setQueue] = useState<QAQueueItem[] | null>(null);
  const [recent, setRecent] = useState<QAReview[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState<{ mr: QAMRRef; tab: 'findings'; autoRun?: QAAutoRun['kind'] } | null>(null);
  const ws = useQAScopeStore((s) => s.workspaceId);
  const gitConns = useGitConnectionStore((s) => s.connections);
  const fetchGit = useGitConnectionStore((s) => s.fetchConnections);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [q, r] = await Promise.all([qaAPI.reviewQueue(), qaAPI.reviews()]);
      setQueue(q.data?.items ?? []);
      setRecent(r.data);
    } catch (e) {
      toast({ title: (e as { response?: { data?: { error?: string } } })?.response?.data?.error || t('review.loadFailed'), variant: 'destructive' });
      setQueue([]);
    } finally {
      setLoading(false);
    }
  }, [t, toast]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (!gitConns.length) void fetchGit(); }, [gitConns.length, fetchGit]);

  const refOf = (q: QAQueueItem): QAMRRef => ({ linkId: q.linkId, gitConnectionId: q.gitConnectionId, provider: q.provider, project: q.project, iid: q.iid, title: q.title, webUrl: q.webUrl, headSha: q.headSha });
  const refOfReview = (r: QAReview): QAMRRef => ({ linkId: r.linkId, gitConnectionId: r.gitConnectionId, provider: r.provider, project: r.project, iid: r.iid, title: r.title, webUrl: r.webUrl, headSha: r.headSha });

  return (
    <div className="space-y-6">
      <AgentRunCard runKey="queue" prompt={queuePrompt(ws)} tools={QUEUE_TOOLS} title={t('reviews.workQueue')} hint={t('reviews.workQueueHint')}
        doneCheck={async () => {
          const q = await qaAPI.reviewQueue();
          const mine = (q.data?.items ?? []).filter((i) => i.reason !== 'open');
          void load();
          return mine.length === 0;
        }}
        onDone={() => void load()} />

      <section className="space-y-2">
        <div className="flex items-center gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t('reviews.queue')}</h3>
          {queue && <span className="text-xs text-muted-foreground">{queue.length}</span>}
          <Button size="sm" variant="ghost" className="ml-auto h-7 gap-1 text-xs" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={cn('h-3 w-3', loading && 'animate-spin')} />{t('radar.refresh')}
          </Button>
        </div>
        {queue === null ? (
          <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />{t('review.loading')}</div>
        ) : queue.length === 0 ? (
          <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">{t('reviews.queueEmpty')}</p>
        ) : (
          <div className="divide-y rounded-lg border">
            {queue.map((q) => (
              <div key={`${q.linkId}:${q.iid}:${q.kind ?? 'review'}`} className="flex flex-wrap items-center gap-3 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{q.title}</div>
                  <div className="text-[11px] text-muted-foreground"><span className="font-mono">{mrLabel(q)}</span> · {q.author} · {t(`reviews.reason.${q.reason}`)}{q.kind === 'verify' ? <span className="ml-1.5 rounded border border-teal-500/40 bg-teal-500/10 px-1 text-teal-700 dark:text-teal-400">{t('reviews.verifyKind', { count: q.openFindings ?? 0 })}</span> : null}{q.kind === 'round' ? <span className="ml-1.5 rounded border border-sky-500/40 bg-sky-500/10 px-1 text-sky-700 dark:text-sky-400">{q.openFindings ? t('rounds.queueOpen', { count: q.openFindings }) : t('rounds.queueNew')}</span> : null}{q.claimedBy ? ` · ${t('reviews.claimedByYou')}` : ''}</div>
                </div>
                <Button size="sm" variant="secondary" className="h-7 gap-1 text-xs" onClick={() => setOpen({ mr: refOf(q), tab: 'findings', autoRun: q.kind === 'verify' ? 'verify' : q.kind === 'round' ? 'round' : 'review' })}>
                  <Terminal className="h-3 w-3" />{q.kind === 'verify' ? t('reviews.verifyWithAgent') : q.kind === 'round' ? t('rounds.checkWithAgent') : t('reviews.reviewWithAgent')}
                </Button>
                <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setOpen({ mr: refOf(q), tab: 'findings' })}>{t('inbox.open')}</Button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t('reviews.recent')}</h3>
        {recent.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('reviews.noneYet')}</p>
        ) : (
          <div className="divide-y rounded-lg border">
            {recent.slice(0, 50).map((r) => (
              <button key={r.id} type="button" onClick={() => setOpen({ mr: refOfReview(r), tab: 'findings' })} className="flex w-full flex-wrap items-center gap-2 px-3 py-2 text-left hover:bg-accent/40">
                <Bot className="h-3.5 w-3.5 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate text-sm">{r.title}</span>
                <span className="font-mono text-[11px] text-muted-foreground">{mrLabel(r)}</span>
                <ReviewChip review={{ id: r.id, status: r.status, pending: (r.counts.pending ?? 0) + (r.counts.approved ?? 0), posted: r.counts.posted ?? 0 }} />
                <span className="text-[11px] text-muted-foreground">{age(r.updatedAt)}</span>
              </button>
            ))}
          </div>
        )}
      </section>

      {open && <MRDrawer mr={open.mr} initialTab={open.tab} autoRun={open.autoRun} onClose={() => setOpen(null)} onChanged={() => void load()} />}
    </div>
  );
}
