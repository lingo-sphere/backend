/** Choice/guess correctness is authoritative; default score fields cannot override it. */
export function pronunciationCorrect(row: any): boolean {
  if (
    row.user_selected_option &&
    typeof row.is_minimal_pair_correct === 'boolean'
  )
    return row.is_minimal_pair_correct;
  if (row.user_guess && typeof row.is_transcription_correct === 'boolean')
    return row.is_transcription_correct;
  return (
    Number(row.ai_evaluation?.overall_score ?? row.overall_score ?? 0) >= 70
  );
}
