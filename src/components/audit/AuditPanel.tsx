import { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Shield, RefreshCw, ChevronDown, ChevronRight } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { auditAPI } from '@/services/api';
import type { AuditLog } from '@/types';

const PAGE_SIZE = 50;
const ALL = '__all__';

type Variant = 'default' | 'success' | 'destructive' | 'warning' | 'info' | 'secondary';

const actionColors: Record<string, Variant> = {
  create: 'success',
  update: 'info',
  delete: 'destructive',
  execut: 'warning',
  login: 'secondary',
  logout: 'secondary',
};

function getActionVariant(action: string): Variant {
  const lower = action.toLowerCase();
  for (const [key, variant] of Object.entries(actionColors)) {
    if (lower.includes(key)) return variant;
  }
  return 'secondary';
}

function formatTimestamp(dateStr: string, t: TFunction<'audit'>): string {
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return dateStr;
  const diffMins = Math.floor((Date.now() - date.getTime()) / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);
  if (diffMins < 1) return t('time.justNow');
  if (diffMins < 60) return t('time.minutesAgo', { count: diffMins });
  if (diffHours < 24) return t('time.hoursAgo', { count: diffHours });
  if (diffDays < 7) return t('time.daysAgo', { count: diffDays });
  return date.toLocaleDateString();
}

// Older rows were stored as "unknown" when the BE's route table missed the
// path; name them from the stored "METHOD /api/<resource>/…" line instead.
// (The BE names new rows from the route template, so this is only for
// history.)
function resourceLabel(log: Pick<AuditLog, 'resource' | 'details'>): string {
  if (log.resource && log.resource !== 'unknown') return log.resource;
  const path = (log.details ?? '').split(' ')[1] ?? '';
  const seg = path.replace(/^\/api\//, '').split('/').find((s) => s && !s.startsWith(':'));
  if (!seg) return log.resource || '—';
  // Same plural trim as the BE's singular() in middleware/audit.go.
  const name = seg.replace(/-/g, '_');
  if (name.length <= 3) return name;
  if (name.endsWith('ies')) return name.slice(0, -3) + 'y';
  if (/(ches|shes|sses|xes)$/.test(name)) return name.slice(0, -2);
  if (name.endsWith('s') && !name.endsWith('ss') && !name.endsWith('us')) return name.slice(0, -1);
  return name;
}

function DetailRow({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  return (
    <div className="flex gap-2 text-[10px]">
      <span className="text-muted-foreground shrink-0 w-16">{label}</span>
      <span className="font-mono break-all select-text">{value}</span>
    </div>
  );
}

function AuditRow({ log }: { log: AuditLog }) {
  const { t } = useTranslation('audit');
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-md border bg-card hover:bg-accent/50 transition-colors">
      <button
        type="button"
        className="w-full text-left p-2"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <div className="flex items-center gap-2">
          {open ? (
            <ChevronDown className="h-3 w-3 text-muted-foreground shrink-0" />
          ) : (
            <ChevronRight className="h-3 w-3 text-muted-foreground shrink-0" />
          )}
          <Badge variant={getActionVariant(log.action)} className="text-[10px] px-1.5 py-0 shrink-0">
            {log.action}
          </Badge>
          <span className="text-xs font-medium truncate flex-1">{resourceLabel(log)}</span>
          <span className="text-[10px] text-muted-foreground shrink-0">
            {formatTimestamp(log.createdAt, t)}
          </span>
        </div>
        {!open && log.details && (
          <p className="text-[10px] text-muted-foreground mt-1 truncate pl-5">{log.details}</p>
        )}
      </button>
      {open && (
        <div className="px-2 pb-2 pl-7 space-y-0.5">
          <DetailRow label={t('detail.time')} value={new Date(log.createdAt).toLocaleString()} />
          <DetailRow label={t('detail.request')} value={log.details} />
          <DetailRow label={t('detail.resourceId')} value={log.resourceId} />
          <DetailRow label={t('detail.ip')} value={log.ipAddress} />
          <DetailRow label={t('detail.userAgent')} value={log.userAgent} />
        </div>
      )}
    </div>
  );
}

export function AuditPanel() {
  const { t } = useTranslation('audit');
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [action, setAction] = useState('');
  const [resource, setResource] = useState('');
  const [facets, setFacets] = useState<{ actions: string[]; resources: string[] }>({ actions: [], resources: [] });

  const fetchFacets = useCallback(async () => {
    try {
      // The api client unwraps a lone {"data": …} envelope.
      const res = await auditAPI.facets();
      const d = res.data;
      setFacets({ actions: d?.actions ?? [], resources: d?.resources ?? [] });
    } catch {
      setFacets({ actions: [], resources: [] });
    }
  }, []);

  // Only the latest request may update the list: a slow reply for an older
  // filter must not overwrite the current one.
  const reqSeq = useRef(0);

  const fetchPage = useCallback(
    async (p: number) => {
      const seq = ++reqSeq.current;
      setLoading(true);
      try {
        const params: Record<string, string> = { page: String(p), pageSize: String(PAGE_SIZE) };
        if (action) params.action = action;
        if (resource) params.resource = resource;
        const res = await auditAPI.logs(params);
        const rows = res.data?.data;
        const list: AuditLog[] = Array.isArray(rows) ? rows : [];
        if (seq !== reqSeq.current) return;
        // New rows arriving between pages shift the offset; skip ids we have.
        setLogs((prev) => {
          if (p === 1) return list;
          const seen = new Set(prev.map((l) => l.id));
          return [...prev, ...list.filter((l) => !seen.has(l.id))];
        });
        const tot = res.data?.pagination?.total;
        setTotal(typeof tot === 'number' ? tot : null);
        setPage(p);
      } catch {
        if (seq === reqSeq.current && p === 1) {
          setLogs([]);
          setTotal(null);
        }
      } finally {
        if (seq === reqSeq.current) setLoading(false);
      }
    },
    [action, resource],
  );

  useEffect(() => {
    fetchPage(1);
  }, [fetchPage]);

  useEffect(() => {
    fetchFacets();
  }, [fetchFacets]);

  const refresh = () => {
    fetchFacets();
    fetchPage(1);
  };

  const hasMore = total !== null && logs.length < total;

  return (
    <div className="p-2 space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs text-muted-foreground">
          {total === null
            ? t(logs.length === 1 ? 'logs.countOne' : 'logs.countOther', { count: logs.length })
            : t('logs.shownOf', { shown: logs.length, total })}
        </span>
        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6"
          onClick={refresh}
          disabled={loading}
          aria-label={t('refresh')}
        >
          <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
        </Button>
      </div>

      {facets.actions.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {['', ...facets.actions].map((a) => (
            <button
              key={a || ALL}
              type="button"
              onClick={() => setAction(a)}
              className={`text-[10px] px-2 py-0.5 rounded-full border transition-colors ${
                action === a ? 'bg-primary text-primary-foreground border-primary' : 'hover:bg-accent'
              }`}
            >
              {a || t('filters.allActions')}
            </button>
          ))}
        </div>
      )}

      {facets.resources.length > 0 && (
        <Select value={resource || ALL} onValueChange={(v) => setResource(v === ALL ? '' : v)}>
          <SelectTrigger className="h-7 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL} className="text-xs">
              {t('filters.allResources')}
            </SelectItem>
            {facets.resources.map((r) => (
              <SelectItem key={r} value={r} className="text-xs">
                {r === 'unknown' ? t('filters.other') : r}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}

      {loading && logs.length === 0 ? (
        <div className="flex items-center justify-center py-8">
          <div className="h-4 w-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      ) : logs.length === 0 ? (
        <div className="text-center py-8">
          <Shield className="h-8 w-8 mx-auto text-muted-foreground/40 mb-2" />
          <p className="text-xs text-muted-foreground">{t('logs.empty')}</p>
        </div>
      ) : (
        <div className="space-y-1">
          {logs.map((log) => (
            <AuditRow key={log.id} log={log} />
          ))}
          {hasMore && (
            <Button
              variant="ghost"
              size="sm"
              className="w-full h-7 text-xs"
              onClick={() => fetchPage(page + 1)}
              disabled={loading}
            >
              {t('loadMore')}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
