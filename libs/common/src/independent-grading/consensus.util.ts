export type GradingStatus = 'OPEN' | 'IN_PROGRESS' | 'ADJUDICATION_REQUIRED' | 'FINALIZED';
export interface RaterVote { reviewer_id: string; score: number; outcome: string; assessment: any; submitted_at: Date | string }
const negative = (o: string) => ['OFF_TOPIC', 'UNGRADABLE'].includes(o);
const severity = (o: string) => ({ ON_TASK: 0, PARTIAL: 1, OFF_TOPIC: 2, UNGRADABLE: 3 }[o] ?? 0);
const stricter = (outcomes: string[]) => [...outcomes].sort((a, b) => severity(b) - severity(a))[0];

export function deriveConsensus(votes: RaterVote[], policy?: { partial_caps_enabled?: boolean }) {
  if (!votes.length) return { grading_status: 'OPEN' as GradingStatus, consensus: null };
  if (votes.length === 1) return { grading_status: 'IN_PROGRESS' as GradingStatus, consensus: null };
  let selected: RaterVote[], outcome: string, score: number, method: string;
  const [a, b, c] = votes;
  if (votes.length === 2) {
    if (Math.abs(a.score - b.score) > 10 || negative(a.outcome) !== negative(b.outcome))
      return { grading_status: 'ADJUDICATION_REQUIRED' as GradingStatus, consensus: null };
    selected = [a, b]; outcome = stricter([a.outcome, b.outcome]); score = Math.round((a.score + b.score) / 2); method = 'TWO_RATER_MEAN';
  } else {
    const pairs = [[a, b], [a, c], [b, c]].map(pair => ({ pair, distance: Math.abs(pair[0].score - pair[1].score) }));
    const min = Math.min(...pairs.map(p => p.distance)), nearest = pairs.filter(p => p.distance === min);
    const median = [...votes].sort((x, y) => x.score - y.score || severity(x.outcome) - severity(y.outcome) || x.reviewer_id.localeCompare(y.reviewer_id))[1];
    selected = nearest.length > 1 ? [median] : nearest[0].pair;
    score = nearest.length > 1 ? median.score : Math.round((selected[0].score + selected[1].score) / 2);
    const majority = votes.find(v => votes.filter(x => x.outcome === v.outcome).length >= 2);
    outcome = majority?.outcome || (nearest.length > 1 ? median.outcome : stricter(selected.map(v => v.outcome)));
    method = nearest.length > 1 ? 'THREE_RATER_MEDIAN_TIE' : 'THREE_RATER_CLOSEST_PAIR';
  }
  const beforePolicy = score;
  if (negative(outcome)) score = 0;
  else if (outcome === 'PARTIAL' && policy?.partial_caps_enabled) score = Math.min(score, 79);
  return { grading_status: 'FINALIZED' as GradingStatus, consensus: { version: 'blind-consensus-v2', score, outcome,
    pre_policy_score: beforePolicy, method, selected_reviewers: selected.map(v => v.reviewer_id),
    ratings: votes.map((v, i) => ({ label: `GV${i + 1}`, reviewer_id: v.reviewer_id, score: v.score, outcome: v.outcome, feedback: v.assessment.feedback })),
    feedback: votes.map((v, i) => `GV${i + 1}: ${v.assessment.feedback}`).join('\n\n'), finalized_at: new Date() } };
}

export function aiFirstRaterDiscrepancy(vote: RaterVote | undefined, baseline: any) {
  if (!vote) return false;
  return (typeof baseline?.score === 'number' && Math.abs(vote.score - baseline.score) > 10) ||
    (typeof baseline?.outcome === 'string' && vote.outcome !== baseline.outcome);
}
export function triageRank(status: string, discrepancy: boolean) {
  return status === 'ADJUDICATION_REQUIRED' ? 0 : status === 'IN_PROGRESS' ? discrepancy ? 1 : 2 : 3;
}
