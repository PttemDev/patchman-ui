import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import type { QAMRRef } from '@/types';
import { MRSummary } from './MRSummary';
import { ReviewPanel } from './ReviewPanel';
import { useMRTimeline } from './mrTimeline';

export interface QALinkHit { linkId: string; workspaceId?: string; gitProject: string; provider: string }

// "Kalite" tab of the Git tool's MR screen (QA_MR_LOOP_RFC Q1.b): the same
// summary (whose turn, "Hazır mı?", rounds) and findings as the Hub's MR
// page, for projects linked in a QA space.
export default function MRQuality({ links, iid }: { links: QALinkHit[]; iid: number }) {
  const { t } = useTranslation('qa');
  const [pick, setPick] = useState(0);
  const link = links[Math.min(pick, links.length - 1)];
  const tl = useMRTimeline(link ? { linkId: link.linkId, iid } : null);
  const ref = useMemo<QAMRRef | null>(() => {
    const m = tl.timeline?.mr;
    return m ? { linkId: link.linkId, gitConnectionId: m.gitConnectionId, provider: m.provider, project: m.project, iid: m.iid, title: m.title, webUrl: m.webUrl, headSha: m.headSha } : null;
  }, [tl.timeline, link]);
  if (!link) return null;
  return (
    <div className="min-h-0 flex-1 overflow-auto">
      {links.length > 1 && (
        <div className="flex items-center gap-2 border-b px-5 py-2 text-xs">
          <span className="text-muted-foreground">{t('quality.space')}</span>
          <select value={pick} onChange={(e) => setPick(Number(e.target.value))} className="rounded border bg-background px-1.5 py-0.5" aria-label={t('quality.space')}>
            {links.map((l, i) => <option key={l.linkId} value={i}>{l.workspaceId ? t('quality.teamSpace', { n: i + 1 }) : t('quality.personal')}</option>)}
          </select>
        </div>
      )}
      <MRSummary timeline={tl.timeline} error={tl.error} loading={tl.loading} onReload={() => void tl.reload()} />
      {ref ? <div className="border-t"><ReviewPanel mr={ref} onChanged={() => void tl.reload()} /></div> : !tl.error && <div className="flex items-center gap-2 p-5 text-xs text-muted-foreground"><Loader2 className="h-3.5 w-3.5 animate-spin" /></div>}
    </div>
  );
}
