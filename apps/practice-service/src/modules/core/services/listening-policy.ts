import { BadRequestException, ConflictException } from '@nestjs/common';

/** A session keeps its own policy so later admin edits cannot change an active exercise. */
export function listeningPolicy(
  rows: any[],
  part: number,
  preset = 'standard',
  custom?: number,
) {
  const factor = { quick: 0.75, standard: 1, intensive: 1.5 }[preset] || 1;
  const groups = rows.map((row) => {
    const settings = row.settings || {};
    return {
      media: {
        audio_url: row.audio_url || '',
        audio_media_id: row.audio_media_id || row.media_id || '',
        image_url: row.image_url || '',
        image_media_id: row.image_media_id || '',
      },
      allow_replay: settings.allow_replay ?? part !== 2,
      replay_limit: settings.replay_limit ?? 1,
      show_image_before: settings.show_image_before ?? true,
      show_questions_before_audio: settings.show_questions_before_audio ?? true,
      time_limit_seconds: Math.max(
        1,
        Math.ceil(
          (settings.time_per_question ?? (part === 2 ? 10 : 8)) *
            (part >= 3 ? 3 : 1) *
            factor,
        ),
      ),
      segments:
        part === 3
          ? (row.segments || []).map((segment) => ({
              start_time: segment.start_time,
              end_time: segment.end_time,
              text: segment.text,
              text_vi: segment.text_vi,
            }))
          : [],
    };
  });
  if (custom && groups.length) {
    if (custom < groups.length)
      throw new BadRequestException(
        'Thời gian tùy chỉnh phải đủ ít nhất một giây mỗi nhóm câu',
      );
    const total = groups.reduce((sum, row) => sum + row.time_limit_seconds, 0);
    // Preserve the exact custom budget, allocating the remainder to the last group.
    let assigned = 0;
    groups.forEach((row, index) => {
      row.time_limit_seconds =
        index === groups.length - 1
          ? Math.max(1, custom - assigned)
          : 1 +
            Math.floor(
              ((custom - groups.length) * row.time_limit_seconds) / total,
            );
      assigned += row.time_limit_seconds;
    });
  }
  return {
    version: 1,
    groups,
    total_seconds: groups.reduce((sum, row) => sum + row.time_limit_seconds, 0),
  };
}

export function assertListeningTime(
  session: any,
  provided: Record<string, string> = {},
) {
  const draft = session.metadata?.listening_draft;
  for (const [key, answer] of Object.entries(provided)) {
    const index = Number(key.split('_')[0]);
    const limit =
      session.metadata?.listening_policy?.groups[index]?.time_limit_seconds;
    if (
      limit &&
      (draft?.group_elapsed?.[index] || 0) >= limit &&
      answer !== (draft?.answers?.[key] ?? session.answers?.[key])
    )
      throw new ConflictException(
        'Đoạn/câu đã hết thời gian, không thể đổi đáp án',
      );
  }
}

/** Legacy replay endpoints and the current player share one allowance. */
export async function reserveListeningReplay(
  model: any,
  where: any,
  session: any,
  index: number,
  config: any,
) {
  const previous = session.metadata?.media_state?.[index];
  const replayPath = `metadata.replays.${index}`;
  const mediaPath = `metadata.media_state.${index}`;
  const recorded = session.metadata?.replays?.[index];
  const used = Math.max(
    recorded || 0,
    Math.max(0, (previous?.starts || 1) - 1),
  );
  const limit = config.allow_replay === false ? 0 : config.replay_limit ?? 1;
  if (used >= limit) return null;
  const next = { starts: used + 2, completed: false };
  const initialize = session.metadata == null;
  const write = await model.collection.updateOne(
    {
      ...where,
      status: 'IN_PROGRESS',
      [replayPath]: recorded ?? { $exists: false },
      [mediaPath]: previous || { $exists: false },
    },
    {
      $set: initialize
        ? {
            metadata: {
              replays: { [index]: used + 1 },
              media_state: { [index]: next },
            },
          }
        : { [replayPath]: used + 1, [mediaPath]: next },
    },
  );
  if (!write.matchedCount)
    throw new ConflictException('Lượt nghe đã thay đổi, hãy tải lại phiên');
  return limit - used - 1;
}

export function listeningPolicyView(
  response: any,
  policy: any,
  media: any = {},
) {
  const field = response.questions
    ? 'questions'
    : response.conversations
    ? 'conversations'
    : 'talks';
  if (!policy?.groups) {
    // Keep legacy timing intact, but restore the same playback state enforced by the API.
    const allowReplay = response.part_number !== 2;
    response[field] = (response[field] || []).map((row, index) => ({
      ...row,
      settings: { ...row.settings, allow_replay: allowReplay, replay_limit: 1 },
      play_count: media[index]?.starts || 0,
      playback_completed: Boolean(media[index]?.completed),
      has_listened: Boolean(media[index]?.completed || media[index]?.starts > 1),
      replay_remaining: allowReplay ? Math.max(0, 1 - Math.max(0, (media[index]?.starts || 0) - 1)) : 0,
    }));
    return response;
  }
  response[field] = response[field].map((row, index) => {
    const config = policy.groups[index];
    const { segments, media: sourceMedia, ...settings } = config;
    return {
      ...row,
      ...sourceMedia,
      transcript: undefined,
      ...settings,
      settings,
      play_count: media[index]?.starts || 0,
      playback_completed: Boolean(media[index]?.completed),
      replay_remaining: config.allow_replay === false
        ? 0
        : Math.max(0, (config.replay_limit ?? 1) - Math.max(0, (media[index]?.starts || 0) - 1)),
      has_listened: Boolean(
        media[index]?.completed || media[index]?.starts > 1,
      ),
      segments:
        media[index]?.completed ||
        media[index]?.starts > 1 ||
        response.status === 'COMPLETED'
          ? segments
          : [],
    };
  });
  response.total_time_seconds = policy.total_seconds;
  response.settings =
    policy.groups.length === 1
      ? {
          ...response.settings,
          ...policy.groups[0],
          segments: undefined,
          media: undefined,
        }
      : response.settings;
  return response;
}
