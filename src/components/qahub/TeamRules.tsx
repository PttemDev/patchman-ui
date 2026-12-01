import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Eye, FileCode2, Loader2, Pencil, Plus, ScrollText, Trash2, Wand2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/components/ui/use-toast';
import { confirmDialog } from '@/components/ui/confirm';
import { qaAPI } from '@/services/api';
import type { QAEffectiveRules, QAProjectLink, QARule, QARuleDoc } from '@/types';

// Team rules and skills of the QA space and a preview of what one MR's agent
// gets (QA_AGENT_RULES_PLAN Q1.d-2).

const ALL = '__all__';
const errText = (e: unknown, fb: string) => (e as { response?: { data?: { error?: string } } })?.response?.data?.error || fb;

type Draft = Pick<QARule, 'kind' | 'name' | 'description' | 'body' | 'appliesTo' | 'jiraProjects' | 'linkId' | 'enabled'>;
const EMPTY: Draft = { kind: 'rule', name: '', description: '', body: '', appliesTo: '', jiraProjects: '', linkId: '', enabled: true };

export function TeamRules() {
  const { t } = useTranslation('qa');
  const { toast } = useToast();
  const [rules, setRules] = useState<QARule[] | null>(null);
  const [links, setLinks] = useState<QAProjectLink[]>([]);
  const [editing, setEditing] = useState<QARule | 'new' | null>(null);
  const [preview, setPreview] = useState(false);

  const load = useCallback(() => {
    qaAPI.rules().then((r) => setRules(r.data)).catch(() => setRules([]));
  }, []);
  useEffect(() => {
    load();
    qaAPI.links().then((r) => setLinks(r.data)).catch(() => setLinks([]));
  }, [load]);

  const toggle = async (r: QARule, on: boolean) => {
    try {
      const res = await qaAPI.updateRule(r.id, { enabled: on });
      setRules((rs) => (rs ?? []).map((x) => (x.id === r.id ? res.data : x)));
    } catch (e) {
      toast({ title: errText(e, t('rules.team.saveFailed')), variant: 'destructive' });
    }
  };
  const del = async (r: QARule) => {
    if (!(await confirmDialog({ title: t('rules.team.deleteTitle', { name: r.name }), description: t('rules.team.deleteHint'), destructive: true }))) return;
    try {
      await qaAPI.deleteRule(r.id);
      load();
    } catch (e) {
      toast({ title: errText(e, t('rules.team.saveFailed')), variant: 'destructive' });
    }
  };
  const linkName = (id: string) => links.find((l) => l.id === id)?.gitProject ?? id.slice(0, 8);

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Label className="flex items-center gap-1.5"><ScrollText className="h-3.5 w-3.5 text-primary" />{t('rules.team.title')}</Label>
        <div className="ml-auto flex gap-2">
          <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs" onClick={() => setPreview(true)} disabled={links.length === 0}><Eye className="h-3.5 w-3.5" />{t('rules.preview.open')}</Button>
          <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs" onClick={() => setEditing('new')}><Plus className="h-3.5 w-3.5" />{t('rules.team.add')}</Button>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{t('rules.team.hint')}</p>
      {rules === null ? (
        <div className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />{t('settings.links.loading')}</div>
      ) : rules.length === 0 ? (
        <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">{t('rules.team.empty')}</p>
      ) : (
        <ul className="divide-y rounded-md border">
          {rules.map((r) => (
            <li key={r.id} className="flex items-start gap-3 px-3 py-2">
              <Switch checked={r.enabled} onCheckedChange={(on) => void toggle(r, on)} aria-label={t('rules.team.enabled')} className="mt-0.5" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="rounded bg-muted px-1 text-[10px] uppercase tracking-wide">{t(`rules.kind.${r.kind}`)}</span>
                  <span className="font-medium">{r.name}</span>
                  <span className="text-[10px] text-muted-foreground" title={new Date(r.updatedAt).toLocaleString()}>
                    v{r.version} · {t('rules.team.updated', { who: r.updatedByName || '—', when: new Date(r.updatedAt).toLocaleDateString() })}
                  </span>
                </div>
                <div className="mt-0.5 text-[11px] text-muted-foreground">
                  {r.description && <span className="mr-2">{r.description}</span>}
                  <span>{whenText(t, r, r.linkId ? linkName(r.linkId) : '')}</span>
                </div>
              </div>
              <Button variant="ghost" size="icon" className="h-7 w-7" aria-label={t('settings.links.edit')} onClick={() => setEditing(r)}><Pencil className="h-3.5 w-3.5" /></Button>
              <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" aria-label={t('settings.links.delete')} onClick={() => void del(r)}><Trash2 className="h-3.5 w-3.5" /></Button>
            </li>
          ))}
        </ul>
      )}
      {editing && <RuleDialog rule={editing === 'new' ? null : editing} links={links} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
      {preview && <PreviewDialog links={links} onClose={() => setPreview(false)} />}
    </div>
  );
}

function whenText(t: (k: string, o?: Record<string, unknown>) => string, r: QARule, link: string): string {
  const parts: string[] = [];
  if (r.appliesTo) parts.push(t('rules.team.whenPaths', { paths: r.appliesTo.split(/[,\n]/).map((s) => s.trim()).filter(Boolean).join(', ') }));
  if (r.jiraProjects) parts.push(t('rules.team.whenJira', { keys: r.jiraProjects }));
  if (link) parts.push(t('rules.team.whenLink', { link }));
  if (!r.appliesTo && !r.jiraProjects) parts.unshift(r.kind === 'skill' ? t('rules.team.skillListed') : t('rules.team.always'));
  return parts.join(' · ');
}

function RuleDialog({ rule, links, onClose, onSaved }: { rule: QARule | null; links: QAProjectLink[]; onClose: () => void; onSaved: () => void }) {
  const { t } = useTranslation('qa');
  const { toast } = useToast();
  const [d, setD] = useState<Draft>(rule ? { kind: rule.kind, name: rule.name, description: rule.description, body: rule.body, appliesTo: rule.appliesTo, jiraProjects: rule.jiraProjects, linkId: rule.linkId, enabled: rule.enabled } : EMPTY);
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof Draft>(k: K) => (v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const looksSkillMd = /^\s*---\s*\n[\s\S]*?\n---/.test(d.body);

  const save = async () => {
    setSaving(true);
    try {
      if (rule) await qaAPI.updateRule(rule.id, d); else await qaAPI.createRule(d);
      onSaved();
    } catch (e) {
      toast({ title: errText(e, t('rules.team.saveFailed')), variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{rule ? t('rules.team.editTitle') : t('rules.team.newTitle')}</DialogTitle>
          <DialogDescription>{t('rules.team.dialogHint')}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label>{t('rules.team.kind')}</Label>
              <Select value={d.kind} onValueChange={(v) => set('kind')(v as Draft['kind'])}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="rule">{t('rules.kind.rule')}</SelectItem>
                  <SelectItem value="skill">{t('rules.kind.skill')}</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground">{t(`rules.kindHint.${d.kind}`)}</p>
            </div>
            <div className="grid gap-1.5">
              <Label>{t('rules.team.name')}</Label>
              <Input value={d.name} maxLength={120} onChange={(e) => set('name')(e.target.value)} placeholder={looksSkillMd ? t('rules.team.fromFrontmatter') : t('rules.team.namePlaceholder')} />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label>{t('rules.team.description')}</Label>
            <Input value={d.description} maxLength={500} onChange={(e) => set('description')(e.target.value)} placeholder={looksSkillMd ? t('rules.team.fromFrontmatter') : t('rules.team.descriptionPlaceholder')} />
          </div>
          <div className="grid gap-1.5">
            <Label className="flex items-center gap-1.5">{t('rules.team.body')}{looksSkillMd && <span className="inline-flex items-center gap-1 rounded bg-primary/15 px-1 text-[10px] text-primary"><Wand2 className="h-3 w-3" />{t('rules.team.skillMd')}</span>}</Label>
            <Textarea rows={9} maxLength={9000} className="font-mono text-xs" value={d.body} onChange={(e) => set('body')(e.target.value)} placeholder={t('rules.team.bodyPlaceholder')} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label>{t('rules.team.appliesTo')}</Label>
              <Input value={d.appliesTo} onChange={(e) => set('appliesTo')(e.target.value)} className="font-mono text-xs" placeholder={looksSkillMd ? t('rules.team.fromFrontmatter') : '**/payments/**, *.sql'} />
            </div>
            <div className="grid gap-1.5">
              <Label>{t('rules.team.jiraProjects')}</Label>
              <Input value={d.jiraProjects} onChange={(e) => set('jiraProjects')(e.target.value)} className="font-mono text-xs" placeholder="MER, OPS" />
            </div>
          </div>
          <p className="text-[11px] text-muted-foreground">{t('rules.team.filtersHint')}</p>
          <div className="grid gap-1.5">
            <Label>{t('rules.team.link')}</Label>
            <Select value={d.linkId || ALL} onValueChange={(v) => set('linkId')(v === ALL ? '' : v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>{t('rules.team.allLinks')}</SelectItem>
                {links.map((l) => <SelectItem key={l.id} value={l.id}>{l.gitProject}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>{t('rules.team.cancel')}</Button>
          <Button onClick={() => void save()} disabled={saving || !d.body.trim()}>
            {saving && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}{t('settings.links.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Docs({ title, docs, hint }: { title: string; docs: QARuleDoc[]; hint?: string }) {
  if (docs.length === 0) return null;
  return (
    <section className="space-y-1">
      <h4 className="text-xs font-semibold">{title}</h4>
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
      {docs.map((d, i) => (
        <details key={(d.id || d.name) + i} className="rounded border bg-muted/20 px-2 py-1 text-[11px]">
          <summary className="cursor-pointer"><span className="font-medium">{d.name}</span> <span className="text-muted-foreground">{d.ref}</span>{d.description && <span className="text-muted-foreground"> — {d.description}</span>}</summary>
          {d.text && <pre className="mt-1 max-h-60 overflow-auto whitespace-pre-wrap">{d.text}</pre>}
        </details>
      ))}
    </section>
  );
}

function PreviewDialog({ links, onClose }: { links: QAProjectLink[]; onClose: () => void }) {
  const { t } = useTranslation('qa');
  const [linkId, setLinkId] = useState(links[0]?.id ?? '');
  const [iid, setIid] = useState('');
  const [data, setData] = useState<QAEffectiveRules | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const run = async () => {
    const n = parseInt(iid, 10);
    if (!linkId || !n) return;
    setLoading(true);
    setError('');
    try {
      setData((await qaAPI.effectiveRules(linkId, n)).data);
    } catch (e) {
      setData(null);
      setError(errText(e, t('rules.preview.failed')));
    } finally {
      setLoading(false);
    }
  };
  const total = data ? data.rulesUsed.layers.reduce((a, l) => a + l.chars, 0) : 0;

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t('rules.preview.title')}</DialogTitle>
          <DialogDescription>{t('rules.preview.hint')}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-end gap-2">
          <div className="grid min-w-48 flex-1 gap-1.5">
            <Label>{t('rules.preview.link')}</Label>
            <Select value={linkId} onValueChange={setLinkId}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{links.map((l) => <SelectItem key={l.id} value={l.id}>{l.gitProject}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid w-32 gap-1.5">
            <Label>{t('rules.preview.iid')}</Label>
            <Input value={iid} inputMode="numeric" onChange={(e) => setIid(e.target.value.replace(/\D/g, ''))} onKeyDown={(e) => { if (e.key === 'Enter') void run(); }} placeholder="42" />
          </div>
          <Button onClick={() => void run()} disabled={loading || !iid}>{loading && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}{t('rules.preview.run')}</Button>
        </div>
        {error && <p className="text-xs text-destructive">{error}</p>}
        {data && (
          <div className="space-y-3 text-xs">
            <p className="text-muted-foreground">
              {t('rules.preview.summary', { chars: total.toLocaleString(), paths: data.paths, sha: (data.baseSha || '').slice(0, 8) })}
              {data.skill.short && <span className="ml-1 text-amber-700 dark:text-amber-400">{t('rules.preview.short')}</span>}
            </p>
            {data.rulesNotes.length > 0 && <ul className="list-disc pl-5 text-amber-700 dark:text-amber-400">{data.rulesNotes.map((n) => <li key={n}>{n}</li>)}</ul>}
            <section className="space-y-1">
              <h4 className="flex items-center gap-1 text-xs font-semibold"><FileCode2 className="h-3.5 w-3.5" />{t('rules.preview.repoFiles')}</h4>
              {data.repoFiles.length === 0 ? <p className="text-[11px] text-muted-foreground">{t('rules.preview.noRepoFiles')}</p> : (
                <ul className="text-[11px]">
                  {data.repoFiles.map((f) => (
                    <li key={f.path}><span className="font-mono">{f.path}</span> — {f.convention ? t('rules.preview.convention') : t('rules.preview.reviewRule')}{f.applyTo?.length ? ` (${f.applyTo.join(', ')})` : ''}</li>
                  ))}
                </ul>
              )}
            </section>
            <Docs title={t('rules.preview.matched')} docs={data.matchedRules} />
            {data.teamGuide && <Docs title={t('rules.preview.team')} docs={[{ name: t('settings.radar.reviewGuide'), text: data.teamGuide }]} />}
            <Docs title={t('rules.preview.space')} docs={data.spaceRules} />
            <Docs title={t('rules.preview.repo')} docs={data.repoRules} />
            <Docs title={t('rules.preview.conventions')} docs={data.conventions} hint={t('rules.preview.conventionsHint')} />
            <Docs title={t('rules.preview.other')} docs={data.otherSkills} hint={t('rules.preview.otherHint')} />
            {data.personalRules && <Docs title={t('rules.personal.title')} docs={[{ name: t('rules.personal.title'), text: data.personalRules }]} />}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
