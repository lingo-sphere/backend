// Old course clients defaulted missing skill metadata to GRAMMAR. Only repair
// those snapshots when the course question has an explicit TOEIC section label.
const legacySources = ['COURSE_LESSON_QUIZ', 'COURSE_CHAPTER_TEST', 'COURSE_FINAL_TEST', 'EXAM'];
const ambiguousDomains = ['GRAMMAR', 'GENERAL', '', null];
const listeningLabel = /^\s*\[\s*(?:Part\s*[1-4]\b[^\]]*|[^\]]*(?:\bLISTENING\b|ĐỀ (?:THI|KIỂM TRA) NGHE)[^\]]*)\]/i;
const readingLabel = /^\s*\[\s*(?:Part\s*[5-7]\b[^\]]*|[^\]]*(?:\bREADING\b|ĐỀ (?:THI|KIỂM TRA) ĐỌC)[^\]]*)\]/i;

export function resolveMistakeDomain(item: { domain?: string; source_type?: string; question_text?: string }) {
  const domain = item.domain?.trim().toUpperCase();
  if ((!domain || ambiguousDomains.includes(domain)) && legacySources.includes(item.source_type)) {
    if (listeningLabel.test(item.question_text || '')) return 'LISTENING';
    if (readingLabel.test(item.question_text || '')) return 'READING';
  }
  return domain || 'GENERAL';
}

export function mistakeDomainFilter(domain?: string): Record<string, unknown> {
  if (!domain || domain === 'ALL') return {};
  const legacy = (pattern: RegExp) => ({
    source_type: { $in: legacySources },
    'classification_snapshot.domain': { $in: ambiguousDomains },
    question_text: pattern,
  });
  const listening = legacy(listeningLabel), reading = legacy(readingLabel);
  if (domain === 'LISTENING' || domain === 'READING') {
    return { $or: [{ 'classification_snapshot.domain': domain }, domain === 'LISTENING' ? listening : reading] };
  }
  if (domain === 'GRAMMAR' || domain === 'GENERAL') {
    return { 'classification_snapshot.domain': domain, $nor: [listening, reading] };
  }
  return { 'classification_snapshot.domain': domain };
}
