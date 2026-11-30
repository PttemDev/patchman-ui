import type { Environment } from '@/types';
import { replaceVarRefs } from './envVarTokens';

export function substituteEnvVars(text: string, env: Environment | null): string {
  if (!env || !text) return text;
  return replaceVarRefs(text, (name) => env.variables.find((x) => x.key === name && x.enabled)?.value);
}
