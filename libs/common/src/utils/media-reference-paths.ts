// Known persisted references; generic media fields below also cover newly created content.
export const MEDIA_REFERENCE_PATHS: Record<string, Record<string, string[]>> = {
  "AI": {
    "ai_evaluation_results": [
      "input_data.audio_recordings.media_id",
      "input_data.audio_recordings.storage_key",
      "input_data.prompt_file_url",
      "input_data.task_image_id"
    ],
    "ai_cache": [
      "request_data.input.task_image_id"
    ]
  },
  "PRACTICE": {
    "writing_submissions": [
      "review_history.independent_assessment.source_evidence.image_id",
      "task_snapshot.prompt_image_id",
      "task_snapshot.task_image_id"
    ],
    "writing_exercises": [
      "media_id",
      "prompt_image_id"
    ],
    "speaking_attempts": [
      "audio_url",
      "dialogue_turns_results.audio_url",
      "dialogue_turns_results.recording_media_id",
      "dialogue_turns_results.recording_storage_key",
      "recording_media_id",
      "recording_refs.media_id",
      "recording_refs.storage_key",
      "recording_storage_key",
      "task_snapshot.prompt_media_id"
    ],
    "user_speaking_profiles": [
      "best_sample_audio_url"
    ],
    "user_mistakes": [
      "question_data.course_review.audio_url",
      "question_data.course_review.image_url",
      "question_data.course_review.media_url",
      "question_data.listening_review.audio_url"
    ],
    "listening_question_responses": [
      "audio_media_id",
      "audio_url"
    ],
    "practice_sessions": [
      "metadata.listening_policy.groups.media.audio_media_id",
      "metadata.listening_policy.groups.media.audio_url",
      "metadata.listening_policy.groups.media.image_media_id",
      "metadata.listening_policy.groups.media.image_url",
      "metadata.part1_result.details.image_url"
    ],
    "practice_items": [
      "media_id"
    ],
    "listening_exercises": [
      "audio_media_id",
      "audio_url",
      "image_media_id",
      "image_url",
      "media_id"
    ],
    "dictation_attempts": [
      "practice_state.segment_media.6b019e5546619d31ac00a013.audio_segment_media_id",
      "practice_state.segment_media.6b019e5546619d31ac00a013.audio_segment_url",
      "practice_state.segment_media.6b019e5546619d31ac00a014.audio_segment_media_id",
      "practice_state.segment_media.6b019e5546619d31ac00a014.audio_segment_url",
      "practice_state.segment_media.6b019e5546619d31ac00a015.audio_segment_media_id",
      "practice_state.segment_media.6b019e5546619d31ac00a015.audio_segment_url",
      "practice_state.segment_media.6b019e5546619d31ac00a016.audio_segment_media_id",
      "practice_state.segment_media.6b019e5546619d31ac00a016.audio_segment_url",
      "practice_state.segment_media.6b019e5546619d31ac00a017.audio_segment_media_id",
      "practice_state.segment_media.6b019e5546619d31ac00a017.audio_segment_url",
      "practice_state.segment_media.6b019e5546619d31ac00a018.audio_segment_media_id",
      "practice_state.segment_media.6b019e5546619d31ac00a018.audio_segment_url",
      "practice_state.segment_media.6b019e5646619d31ac00a04f.audio_segment_media_id",
      "practice_state.segment_media.6b019e5646619d31ac00a04f.audio_segment_url",
      "practice_state.segment_media.6b019e5646619d31ac00a050.audio_segment_media_id",
      "practice_state.segment_media.6b019e5646619d31ac00a050.audio_segment_url",
      "practice_state.segment_media.6b019e5646619d31ac00a051.audio_segment_media_id",
      "practice_state.segment_media.6b019e5646619d31ac00a051.audio_segment_url",
      "practice_state.segment_media.6b019e5646619d31ac00a052.audio_segment_media_id",
      "practice_state.segment_media.6b019e5646619d31ac00a052.audio_segment_url",
      "practice_state.segment_media.6b019e5646619d31ac00a053.audio_segment_media_id",
      "practice_state.segment_media.6b019e5646619d31ac00a053.audio_segment_url",
      "practice_state.segment_media.6b019e5646619d31ac00a054.audio_segment_media_id",
      "practice_state.segment_media.6b019e5646619d31ac00a054.audio_segment_url",
      "practice_state.segment_media.6b019e5646619d31ac00a055.audio_segment_media_id",
      "practice_state.segment_media.6b019e5646619d31ac00a055.audio_segment_url",
      "practice_state.segment_media.6b019e5646619d31ac00a056.audio_segment_media_id",
      "practice_state.segment_media.6b019e5646619d31ac00a056.audio_segment_url",
      "practice_state.segment_media.6b019e5646619d31ac00a057.audio_segment_media_id",
      "practice_state.segment_media.6b019e5646619d31ac00a057.audio_segment_url",
      "practice_state.segment_media.6b019e5646619d31ac00a058.audio_segment_media_id",
      "practice_state.segment_media.6b019e5646619d31ac00a058.audio_segment_url",
      "practice_state.segment_media.6b019e5646619d31ac00a059.audio_segment_media_id",
      "practice_state.segment_media.6b019e5646619d31ac00a059.audio_segment_url",
      "practice_state.segment_media.6b019e5646619d31ac00a05a.audio_segment_media_id",
      "practice_state.segment_media.6b019e5646619d31ac00a05a.audio_segment_url",
      "practice_state.segment_media.6b019e5646619d31ac00a05b.audio_segment_media_id",
      "practice_state.segment_media.6b019e5646619d31ac00a05b.audio_segment_url",
      "practice_state.segment_media.6b019e5646619d31ac00a05c.audio_segment_media_id",
      "practice_state.segment_media.6b019e5646619d31ac00a05c.audio_segment_url",
      "practice_state.segment_media.6b019e5646619d31ac00a05d.audio_segment_media_id",
      "practice_state.segment_media.6b019e5646619d31ac00a05d.audio_segment_url",
      "practice_state.segment_media.6b019e5646619d31ac00a05e.audio_segment_media_id",
      "practice_state.segment_media.6b019e5646619d31ac00a05e.audio_segment_url",
      "practice_state.segment_media.6b019e5646619d31ac00a05f.audio_segment_media_id",
      "practice_state.segment_media.6b019e5646619d31ac00a05f.audio_segment_url",
      "practice_state.segment_media.6b019e5646619d31ac00a060.audio_segment_media_id",
      "practice_state.segment_media.6b019e5646619d31ac00a060.audio_segment_url",
      "practice_state.segment_media.6b019e5646619d31ac00a061.audio_segment_media_id",
      "practice_state.segment_media.6b019e5646619d31ac00a061.audio_segment_url",
      "practice_state.segment_media.6b019e5646619d31ac00a062.audio_segment_media_id",
      "practice_state.segment_media.6b019e5646619d31ac00a062.audio_segment_url",
      "practice_state.segment_media.6b019e5646619d31ac00a063.audio_segment_media_id",
      "practice_state.segment_media.6b019e5646619d31ac00a063.audio_segment_url",
      "practice_state.segment_media.6b019e5646619d31ac00a064.audio_segment_media_id",
      "practice_state.segment_media.6b019e5646619d31ac00a064.audio_segment_url",
      "practice_state.segment_media.6b019e5646619d31ac00a065.audio_segment_media_id",
      "practice_state.segment_media.6b019e5646619d31ac00a065.audio_segment_url",
      "practice_state.segment_media.6b019e5646619d31ac00a066.audio_segment_media_id",
      "practice_state.segment_media.6b019e5646619d31ac00a066.audio_segment_url",
      "practice_state.source_media.audio_media_id",
      "practice_state.source_media.audio_url"
    ],
    "listening_dictations": [
      "audio_media_id",
      "audio_url"
    ],
    "dictation_segments": [
      "audio_segment_media_id",
      "audio_segment_url"
    ],
    "listening_conversations": [
      "audio_media_id",
      "audio_url"
    ],
    "speaking_exercises": [
      "prompt_media_id"
    ],
    "listening_talks": [
      "audio_media_id",
      "audio_url"
    ],
    "pronunciation_exercises": [
      "minimal_pair.audio_a",
      "minimal_pair.audio_b"
    ]
  },
  "COURSE": {
    "course_modules": [
      "audio_url",
      "challenge_audio_url",
      "challenge_questions.audio_url",
      "challenge_questions.image_url",
      "challenge_questions.media_url",
      "post_mini_questions.audio_url",
      "post_mini_questions.image_url",
      "post_mini_questions.media_url",
      "speaking_file_url",
      "test_audio_url",
      "theory_file_url"
    ],
    "course_lessons": [
      "video_url"
    ],
    "courses": [
      "document_url",
      "final_test_audio_url",
      "final_test_questions.audio_url",
      "final_test_questions.image_url",
      "final_test_questions.media_url",
      "final_test_speaking_file_url",
      "thumbnail_url"
    ],
    "wishlists": [
      "items.thumbnail_url"
    ]
  },
  "PROGRESS": {
    "course_test_sessions": [
      "assessment_snapshot.questions.audio_url",
      "assessment_snapshot.questions.image_url",
      "assessment_snapshot.questions.media_url",
      "assessment_snapshot.quiz_audio",
      "assessment_snapshot.speaking.prompt_file_url",
      "mistake_sync.mistakes.question_data.course_review.audio_url",
      "mistake_sync.mistakes.question_data.course_review.image_url",
      "mistake_sync.mistakes.question_data.course_review.media_url",
      "raw_questions.audio_url",
      "raw_questions.image_url",
      "raw_questions.media_url",
      "result.wrong_questions.image_url",
      "result.wrong_questions.media_url"
    ],
    "user_skill_submissions": [
      "audio_url",
      "recording_refs.media_id",
      "recording_refs.storage_key",
      "task_snapshot.prompt_file_url"
    ]
  },
  "COMMUNITY": {
    "community_members": [
      "user_avatar"
    ],
    "chat_messages": [
      "attachments",
      "reactions.users.user_avatar",
      "sender_avatar"
    ]
  },
  "USER": {
    "user_profiles": [
      "avatar_url"
    ]
  },
  "EXAM": {
    "toeic_exams": [
      "audio_url",
      "questions.audio_url",
      "questions.image_url",
      "questions.media_url"
    ],
    "toeic_exam_answers": [
      "recording_media_id",
      "recording_storage_key"
    ]
  },
  "VOCABULARY": {
    "vocabularies": [
      "uk",
      "us"
    ],
    "ipa_symbols": [
      "audio_url",
      "audio_url_uk",
      "audio_url_us",
      "example_audio_url",
      "example_audio_url_uk",
      "example_audio_url_us"
    ],
    "grammar_points": [
      "image_url"
    ],
    "flashcards": [
      "audio_url"
    ],
    "review_sessions": [
      "learning_state.current.response.prompt.audio_url",
      "learning_state.current.response.prompt.audio_url_uk",
      "learning_state.current.response.prompt.audio_url_us",
      "learning_state.items.word.uk",
      "learning_state.items.word.us"
    ],
    "toeic_tips": [
      "image_url"
    ]
  }
};
