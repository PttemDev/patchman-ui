import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BookOpen, ChevronDown, ChevronRight, Loader2, Sparkles, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/use-toast';
import { qaAPI } from '@/services/api';
import type { QAMyRules } from '@/types';
import { setExtraToolsCache } from './agentLaunch';
import { TeamRules } from './TeamRules';

// "AI rules" (QA_AGENT_RULES_PLAN Q1.d-1): PatchMan's QA method every agent
// gets, the person's own rules on top of it and the extra tools their agent
// may use when they start it by hand. The team's rules stay in the radar
// settings above (per QA space).
export function AIRulesSettings() {
  const { t } = useTranslation('qa');
  const { toast } = useToast();
  const [data, setData] = useState<QAMyRules | null>(null);
  const [body, setBody] = useState('');
  const [tools, setTools] = useState<string[]>([]);
  const [tool, setTool] = useState('');
  const [showMethod, setShowMethod] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    qaAPI.myRules()
      .then((r) => { if (!alive) return; setData(r.data); setBody(r.data.body ?? ''); setTools(r.data.extraTools ?? []); })
      .catch(() => { if (alive) setData(null); });
    return () => { alive = false; };
  }, []);

  const maxTools = data?.caps.extraTools ?? 6;
  const addTool = () => {
    const v = tool.trim();
    if (!v || tools.includes(v) || tools.length >= maxTools) return;
    setTools([...tools, v]);
    setTool('');
  };

  const save = async () => {
    setSaving(true);
    try {
      const r = await qaAPI.saveMyRules({ body, extraTools: tools });
      setData(r.data);
      setBody(r.data.body ?? '');
      setTools(r.data.extraTools ?? []);
      setExtraToolsCache(r.data.extraTools ?? []);
      toast({ title: t('rules.saved') });
    } catch (e) {
      toast({ title: (e as { response?: { data?: { error?: string } } })?.response?.data?.error || t('rules.saveFailed'), variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="@container space-y-4 rounded-xl border p-4">
      <div>
        <h3 className="flex items-center gap-2 text-sm font-semibold"><Sparkles className="h-4 w-4 text-primary" />{t('rules.title')}</h3>
        <p className="mt-1 text-xs text-muted-foreground">{t('rules.intro')}</p>
      </div>
      {!data ? (
        <div className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />{t('settings.links.loading')}</div>
      ) : (
        <>
          <div className="rounded-lg border bg-muted/20 p-3">
            <button type="button" className="flex w-full items-center gap-2 text-left text-xs font-medium" onClick={() => setShowMethod((o) => !o)}>
              {showMethod ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              <BookOpen className="h-3.5 w-3.5 text-primary" />
              {t('rules.method.title')}
              <span className="rounded bg-primary/15 px-1 text-[10px] text-primary">v{data.skill.version}</span>
              <span className="ml-auto font-normal text-muted-foreground">{showMethod ? t('rules.method.hide') : t('rules.method.show')}</span>
            </button>
            <p className="mt-1 pl-6 text-[11px] text-muted-foreground">{t('rules.method.hint')}</p>
            {showMethod && (
              <pre className="mt-2 max-h-96 overflow-auto whitespace-pre-wrap rounded bg-background p-3 text-[11px] leading-relaxed">
                {data.skill.text}
                {'\n### ' + t('rules.method.safety') + '\n' + data.skill.safety}
              </pre>
            )}
          </div>

          <TeamRules />

          <div className="grid gap-1.5">
            <Label>{t('rules.personal.title')}</Label>
            <Textarea rows={5} maxLength={data.caps.personal} className="text-xs" value={body}
              placeholder={t('rules.personal.placeholder')} onChange={(e) => setBody(e.target.value)} />
            <p className="text-xs text-muted-foreground">{t('rules.personal.hint')}</p>
          </div>

          <div className="grid gap-1.5">
            <Label>{t('rules.tools.title')}</Label>
            <div className="flex flex-wrap gap-1.5">
              {tools.map((x) => (
                <span key={x} className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[11px]">
                  {x}
                  <button type="button" aria-label={t('rules.tools.remove')} onClick={() => setTools(tools.filter((y) => y !== x))}><X className="h-3 w-3" /></button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <Input value={tool} onChange={(e) => setTool(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTool(); } }}
                className="h-8 font-mono text-xs" placeholder={t('rules.tools.placeholder')} disabled={tools.length >= maxTools} />
              <Button size="sm" variant="outline" className="h-8 text-xs" onClick={addTool} disabled={!tool.trim() || tools.length >= maxTools}>{t('rules.tools.add')}</Button>
            </div>
            <p className="text-xs text-muted-foreground">{t('rules.tools.hint', { max: maxTools })}</p>
          </div>

          <div className="flex justify-end">
            <Button size="sm" onClick={() => void save()} disabled={saving}>
              {saving && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}{t('settings.links.save')}
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
