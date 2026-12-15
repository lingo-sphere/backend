/** Course sessions and exam attempts share the result screen; the source selects its API. */
export function courseResultUrl(courseId: string, sessionId?: string) {
  if (!sessionId) return `/course/${encodeURIComponent(courseId)}`;
  const query = new URLSearchParams({ sourceType: 'COURSE', courseId });
  return `/exam-history/${encodeURIComponent(sessionId)}?${query}`;
}
