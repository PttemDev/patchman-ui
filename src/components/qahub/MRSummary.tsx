import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Bot, CheckCircle2, ChevronDown, ChevronRight, CircleDashed, CircleHelp, GitCommitHorizontal, Hand, Loader2, RefreshCw, ShieldCheck, Sparkles, TestTube2, UserPen, XCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { QAAIBadge, QABall, QAReadiness, QAReadinessItem, QARound, QARulesRecord, QATimeline } from '@/types';
import { useAge } from './qaRadarUtil';

// "Özet" of the MR page (QA_MR_LOOP_RFC Q1.b): whose turn it is, "Hazır
// mı?" with a plain reason per item, and the MR's rounds — one per push.

const BALL_TONE: Record<QABall, string> = {
  draft: 'border-slate-500/40 bg-slate-500/10 text-slate-700 dark:text-slate-300',
  author: 'border-orange-500/50 bg-orange-500/10 text-orange-700 dark:text-orange-400',
  reviewer: 'border-violet-500/50 bg-violet-500/10 text-violet-700 dark:text-violet-400',
  tests: 'border-sky-500/50 bg-sky-500/10 text-sky-700 dark:text-sky-400',
  ready: 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
};

/** "Top kimde?" as a chip (Radar rows, board cards) or a big badge (MR page). */
export function BallBadge({ ball, big }: { ball: QABall; big?: boolean }) {
  const { t } = useTranslation('qa');
  return (
    <span title={t(`ball.${ball}.hint`)}
      className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-full border font-medium', BALL_TONE[ball], big ? 'px-3 py-1 text-sm' : 'px-1.5 py-0.5 text-[10px]')}>
      <Hand className={big ? 'h-4 w-4' : 'h-3 w-3'} />{t(`ball.${ball}.label`)}
    </span>
  );
}

export function AIBadge({ ai }: { ai: QAAIBadge }) {
  const { t } = useTranslation('qa');
  return (
    <span title={t(`ai.${ai}.hint`)} className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-1.5 py-0.5 text-[10px] font-medium',
      ai === 'done' ? 'border-emerald-500/40 text-emerald-700 dark:text-emerald-400' : ai === 'checking' ? 'border-sky-500/40 text-sky-700 dark:text-sky-400' : 'border-muted-foreground/30 text-muted-foreground')}>
      {ai === 'checking' ? <Loader2 className="h-3 w-3 animate-spin" /> : <Bot className="h-3 w-3" />}{t(`ai.${ai}.label`)}
    </span>
  );
}

const STATUS_TONE: Record<QAReadiness['status'], string> = {
  green: 'text-emerald-700 dark:text-emerald-400',
  yellow: 'text-amber-700 dark:text-amber-400',
  red: 'text-red-600 dark:text-red-400',
};

/** "Hazır mı?" as a compact chip for lists. */
export function ReadyChip({ r }: { r: QAReadiness }) {
  const { t } = useTranslation('qa');
  const reds = r.items.filter((i) => i.state === 'red').length;
  return (
    <span title={t(`ready.status.${r.status}`)} className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-1.5 py-0.5 text-[10px] font-medium', STATUS_TONE[r.status])}>
      {r.status === 'red' ? <XCircle className="h-3 w-3" /> : r.status === 'green' ? <CheckCircle2 className="h-3 w-3" /> : <CircleDashed className="h-3 w-3" />}
      {r.status === 'red' ? t('ready.redCount', { count: reds }) : t(`ready.short.${r.status}`)}
    </span>
  );
}

function ItemRow({ it }: { it: QAReadinessItem }) {
  const { t } = useTranslation('qa');
  const Icon = it.state === 'green' ? CheckCircle2 : it.state === 'red' ? XCircle : CircleHelp;
  return (
    <li className="flex items-start gap-2 py-1.5">
      <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', it.state === 'green' ? 'text-emerald-500' : it.state === 'red' ? 'text-red-500' : 'text-muted-foreground')} />
      <div className="min-w-0">
        <div className="text-xs font-medium">{t(`ready.item.${it.key}.label`)}</div>
        <div className={cn('text-[11px]', it.state === 'gray' ? 'text-muted-foreground' : 'text-foreground/80')}>
          {it.state === 'gray' && <span className="mr-1 rounded bg-muted px-1 text-[10px] uppercase tracking-wide">{t('ready.notMeasured')}</span>}
          {t(`ready.item.${it.key}.${it.code}`, { n: it.n ?? 0, m: it.m ?? 0, count: it.n ?? 0 })}
        </div>
      </div>
    </li>
  );
}

const VERDICT_ORDER = ['fixed', 'not_fixed', 'partly', 'obsolete'] as const;

/** "Rules used" of a check (QA_AGENT_RULES_PLAN Q1.d-1): which layers the
 * agent was given; personal rules and the run note open to their text. */
function RulesUsed({ rules }: { rules?: QARulesRecord | null }) {
  const { t } = useTranslation('qa');
  const [open, setOpen] = useState<string | null>(null);
  if (!rules) return <div className="text-muted-foreground">{t('rounds.rules.none')}</div>;
  const keyOf = (l: { source: string; name?: string }) => l.source + "\u0000" + (l.name ?? "");
  const shown = rules.layers.find((l) => keyOf(l) === open);
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-1">
        <span className="inline-flex items-center gap-1 text-muted-foreground"><Sparkles className="h-3 w-3" />{t('rounds.rules.title')}:</span>
        {rules.layers.map((l) => {
          const base = l.name ? `${l.name}${l.ref ? ` ${l.ref}` : ''}` : t(`rounds.rules.source.${l.source}`, { v: l.version ?? 0 });
          const label = base + (l.short ? ` ${t('rounds.rules.short')}` : '') + (l.truncated ? ` ${t('rounds.rules.truncated')}` : '');
          return l.text ? (
            <button key={l.source + (l.name ?? '')} type="button" onClick={() => setOpen(open === keyOf(l) ? null : keyOf(l))}
              title={l.byRunner ? t('rounds.rules.byRunnerHint') : undefined}
              className={cn('rounded border px-1.5 text-[10px] hover:bg-accent/50', l.byRunner && 'border-amber-500/60', open === keyOf(l) && 'bg-accent')}>{label}</button>
          ) : <span key={l.source + (l.name ?? '')} title={t(`rounds.rules.source.${l.source}`, { v: l.version ?? 0 })} className={cn('rounded border px-1.5 text-[10px] text-muted-foreground', l.source === 'convention' && 'border-dashed')}>{label}</span>;
        })}
      </div>
      {shown?.text && <p className="whitespace-pre-wrap rounded bg-muted/40 p-2 text-foreground/80">{shown.text}</p>}
    </div>
  );
}

function RoundRow({ r }: { r: QARound }) {
  const { t } = useTranslation('qa');
  const age = useAge();
  const [open, setOpen] = useState(false);
  const parts: string[] = [];
  if (r.verify) for (const k of VERDICT_ORDER) if (r.verify.verdicts[k]) parts.push(t(`rounds.verdict.${k}`, { count: r.verify.verdicts[k] }));
  if (r.check) {
    const n = Object.values(r.check.new ?? {}).reduce((a, b) => a + b, 0);
    if (n) parts.push(t('rounds.newFindings', { count: n }));
    if (r.check.carried) parts.push(t('rounds.carriedCount', { count: r.check.carried }));
  }
  return (
    <li className="relative pl-6">
      <span className={cn('absolute left-0 top-1 flex h-4 w-4 items-center justify-center rounded-full border bg-background', r.current ? 'border-primary text-primary' : 'text-muted-foreground')}>
        <GitCommitHorizontal className="h-3 w-3" />
      </span>
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full flex-wrap items-center gap-x-2 gap-y-0.5 text-left">
        {open ? <ChevronDown className="h-3 w-3 text-muted-foreground" /> : <ChevronRight className="h-3 w-3 text-muted-foreground" />}
        <span className="text-xs font-semibold">{t('rounds.round', { n: r.n })}</span>
        <span className="font-mono text-[10px] text-muted-foreground">{r.sha.slice(0, 8)}</span>
        {r.current && <span className="rounded bg-primary/15 px-1 text-[10px] text-primary">{t('rounds.current')}</span>}
        {r.rebase && <span className="rounded bg-amber-500/15 px-1 text-[10px] text-amber-700 dark:text-amber-400" title={t('rounds.rebaseHint')}>{t('rounds.rebase')}</span>}
        {r.at && <span className="text-[10px] text-muted-foreground">{age(r.at)}</span>}
        {(r.check?.rules?.byAuthor || r.verify?.rules?.byAuthor) && (
          <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1 text-[10px] text-amber-700 dark:text-amber-400" title={t('rounds.rules.byAuthorHint')}>
            <UserPen className="h-3 w-3" />{t('rounds.rules.byAuthor')}
          </span>
        )}
        {!(r.check?.rules?.byAuthor || r.verify?.rules?.byAuthor) && (r.check?.rules?.runnerRules || r.verify?.rules?.runnerRules) && (
          <span className="inline-flex items-center gap-1 rounded bg-sky-500/15 px-1 text-[10px] text-sky-700 dark:text-sky-400" title={t('rounds.rules.runnerRulesHint')}>
            <UserPen className="h-3 w-3" />{t('rounds.rules.runnerRules')}
          </span>
        )}
        {!(r.check?.rules?.byAuthor || r.verify?.rules?.byAuthor) && (r.check?.rules?.identityUnknown || r.verify?.rules?.identityUnknown) && (
          <span className="inline-flex items-center gap-1 rounded bg-muted px-1 text-[10px] text-muted-foreground" title={t('rounds.rules.identityUnknownHint')}>
            <UserPen className="h-3 w-3" />{t('rounds.rules.identityUnknown')}
          </span>
        )}
      </button>
      <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 pl-5 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1"><Bot className="h-3 w-3" />
          {r.check || r.verify ? (parts.length ? parts.join(' · ') : t('rounds.clean')) : t('rounds.noCheck')}
        </span>
        {r.tests && (
          <span className={cn('inline-flex items-center gap-1', r.tests.failed ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400')}>
            <TestTube2 className="h-3 w-3" />{t('rounds.tests', { passed: r.tests.passed, total: r.tests.passed + r.tests.failed })}
          </span>
        )}
      </div>
      {open && (
        <div className="mt-1 space-y-1 pl-5 text-[11px]">
          {r.check?.summary && <p className="whitespace-pre-wrap rounded bg-muted/40 p-2 text-foreground/80">{r.check.summary}</p>}
          {r.check && <div className="text-muted-foreground">{t(`rounds.kind.${r.check.kind}`)} · {[r.check.agent, r.check.model].filter(Boolean).join(' · ')}</div>}
          {r.check && <RulesUsed rules={r.check.rules} />}
          {!r.check && r.verify && <RulesUsed rules={r.verify.rules} />}
          {r.events.length > 0 ? (
            <ul className="space-y-0.5">
              {r.events.map((e) => (
                <li key={e.id} className="flex gap-2 text-muted-foreground"><span className="w-16 shrink-0">{age(e.at)}</span><span>{t(`rounds.event.${e.kind}`)}</span></li>
              ))}
            </ul>
          ) : <div className="text-muted-foreground">{t('rounds.noEvents')}</div>}
        </div>
      )}
    </li>
  );
}

export function MRSummary({ timeline, error, loading, onReload, onGoFindings }: {
  timeline: QATimeline | null;
  error?: string;
  loading?: boolean;
  onReload: () => void;
  onGoFindings?: () => void;
}) {
  const { t } = useTranslation('qa');
  if (!timeline) {
    return (
      <div className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
        {error ? <span className="text-destructive">{error}</span> : <><Loader2 className="h-4 w-4 animate-spin" />{t('review.loading')}</>}
      </div>
    );
  }
  const r = timeline.mr.readiness;
  return (
    <div className="space-y-5 p-5">
      {r && (
        <div className="flex flex-wrap items-center gap-2">
          <BallBadge ball={r.ball} big />
          <AIBadge ai={r.ai} />
          <span className="text-xs text-muted-foreground">{t(`ball.${r.ball}.hint`)}</span>
          <Button size="sm" variant="ghost" className="ml-auto h-7 gap-1 text-xs" onClick={onReload} disabled={loading}>
            <RefreshCw className={cn('h-3 w-3', loading && 'animate-spin')} />{t('radar.refresh')}
          </Button>
        </div>
      )}
      {r && r.ai !== 'done' && r.ai !== 'checking' && onGoFindings && (
        <button type="button" onClick={onGoFindings} className="w-full rounded-lg border border-dashed p-3 text-left text-xs text-muted-foreground hover:bg-accent/40">
          <Bot className="mr-1 inline h-3.5 w-3.5" />{t('rounds.goCheck')}
        </button>
      )}
      {r && (
        <section className="rounded-xl border p-4">
          <div className="mb-1 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold">{t('ready.title')}</h3>
            <span className={cn('text-xs font-medium', STATUS_TONE[r.status])}>{t(`ready.status.${r.status}`)}</span>
          </div>
          <ul className="divide-y">{r.items.map((it) => <ItemRow key={it.key} it={it} />)}</ul>
          <p className="mt-2 text-[11px] text-muted-foreground">{t('ready.note')}</p>
        </section>
      )}
      <section className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t('rounds.title')}</h3>
        {timeline.rounds.length === 0 ? <p className="text-xs text-muted-foreground">{t('rounds.empty')}</p> : (
          <ol className="space-y-3 border-l border-dashed pl-0 [&>li]:ml-[-9px]">
            {timeline.rounds.map((x) => <RoundRow key={x.sha} r={x} />)}
          </ol>
        )}
      </section>
    </div>
  );
}
