import { ALL_RULE_IDS, type RuleEvaluationResult } from '../rules/rules';
import type { AuditEntry, RuleId } from '../types';

export function buildAuditLog(evaluations: RuleEvaluationResult[]): AuditEntry[] {
  const byRuleId = new Map<RuleId, RuleEvaluationResult>();
  for (const evaluation of evaluations) {
    byRuleId.set(evaluation.ruleId, evaluation);
  }

  return ALL_RULE_IDS.map((ruleId) => {
    const evaluation = byRuleId.get(ruleId);
    if (!evaluation) {
      throw new Error(`Eksik denetim kaydı: ${ruleId} değerlendirme sonucu bulunamadı.`);
    }

    return {
      ruleId: evaluation.ruleId,
      status: evaluation.status,
      severity: evaluation.severity,
      guidelineRef: evaluation.guidelineRef,
      threshold: evaluation.threshold,
      evidenceObservationIds: [...evaluation.evidenceObservationIds],
      computedMetric: evaluation.computedMetric,
      reason: evaluation.reason,
    };
  });
}
