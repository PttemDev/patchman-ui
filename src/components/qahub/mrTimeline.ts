import { useCallback, useEffect, useState } from 'react';
import { qaAPI } from '@/services/api';
import type { QAMRRef, QATimeline } from '@/types';

/** One MR's "Hazır mı?" / "Top kimde?" and rounds (QA_MR_LOOP_RFC Q1.b). */
export function useMRTimeline(mr: Pick<QAMRRef, 'linkId' | 'iid'> | null) {
  const [timeline, setTimeline] = useState<QATimeline | null>(null);
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);
  const linkId = mr?.linkId;
  const iid = mr?.iid;
  const reload = useCallback(async () => {
    if (!linkId || !iid) return;
    setLoading(true);
    try {
      const res = await qaAPI.mrTimeline(linkId, iid);
      setTimeline(res.data);
      setError(undefined);
    } catch (e) {
      setError((e as { response?: { data?: { error?: string } } })?.response?.data?.error || String(e));
    } finally {
      setLoading(false);
    }
  }, [linkId, iid]);
  useEffect(() => { void reload(); }, [reload]);
  return { timeline, error, loading, reload };
}

/** "Round N" of a commit, from the timeline (null = not a known round). */
export function roundOf(timeline: QATimeline | null, sha?: string): number | null {
  if (!timeline || !sha) return null;
  return timeline.rounds.find((r) => r.sha === sha)?.n ?? null;
}
