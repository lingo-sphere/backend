'use strict';
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const taxonomy = require('./taxonomy.json');
const authored = ['a', 'b', 'c', 'd'].flatMap(s => require(`./scenarios-${s}.cjs`));
const cases = new Map(authored.map(row => [row[0], row]));
const byId = new Map(taxonomy.contexts.map(row => [row._id, row]));
const parents = new Set(taxonomy.contexts.map(row => row.parent_id));
const leaves = taxonomy.contexts.filter(row => !parents.has(row._id));
const cap = text => text[0].toUpperCase() + text.slice(1);
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const id = key => hash(`lingosphere-context-coverage-v1:${key}`).slice(0, 24);
const words = text => String(text).match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu) || [];
const technicalRoots = new Set(['ACCOUNTING_AUDIT_TAX', 'ARCHITECTURE_URBAN_DESIGN', 'AVIATION_AEROSPACE', 'CIVIL_MECHANICAL_ENG', 'DIPLOMACY_GLOBAL_AFFAIRS', 'ECONOMICS_BUSINESS', 'ENERGY_ENVIRONMENT', 'GOVERNMENT_PUBLIC_POLICY', 'IT_SOFTWARE', 'LEGAL_COMPLIANCE', 'MEDICINE_CLINICAL', 'SCIENCE_RESEARCH', 'SUPPLY_CHAIN_PROCUREMENT', 'TELECOM_NETWORKING']);
const dailyRoots = new Set(['HOME', 'FAMILY', 'DAILY_ROUTINES_CHORES', 'FAMILY_PARENTING_PETS', 'SOCIALIZING_FRIENDSHIPS', 'SHOPPING_ERRANDS_DAILY', 'FOOD_DRINKS_COOKING']);
function rootOf(context) { let row = context; while (row.parent_id) { row = byId.get(row.parent_id); assert.ok(row, 'Unresolved parent'); } return row; }
function grammarFor(codePattern) { const row = taxonomy.grammar.find(row => codePattern.test(row.code)); assert.ok(row, `Missing grammar ${codePattern}`); return row._id; }
function makeOptions(correct, wrong, seed) {
  const position = parseInt(hash(seed).slice(0, 6), 16) % (wrong.length + 1);
  const texts = [...wrong]; texts.splice(position, 0, correct);
  assert.equal(new Set(texts).size, texts.length);
  return { options: texts.map((text, i) => ({ key: 'ABCD'[i], text, is_correct: i === position })), correct_answer: 'ABCD'[position] };
}
function question(key, text, vi, correct, wrong, evidence, grammar, kind = 'DETAIL_INFORMATION') {
  return { seed_key: key, question_type: 'MULTIPLE_CHOICE', exercise_type: kind,
    question_text_en: text, question_text_vi: vi, grammar_knowledge_id: grammar,
    question_data: { ...makeOptions(correct, wrong, key), alternative_answers: [],
      explanation: `${evidence} The other options contradict the stated plan, add an unsupported assumption, or omit the required check.`,
      explanation_vi: `Căn cứ trong bài: ${evidence} Các lựa chọn còn lại trái với kế hoạch, thêm giả định không có trong bài hoặc bỏ qua bước kiểm tra cần thiết.` } };
}
function listenQuestion(row, n) {
  return { question_index: n, question_text: row.question_text_en, question_text_vi: row.question_text_vi,
    question_type: ['DETAIL', 'NEXT_ACTION', 'DETAIL'][n], ...row.question_data, grammar_knowledge_id: row.grammar_knowledge_id };
}
function build() {
  assert.equal(authored.length, cases.size, 'Duplicate authored context');
  assert.equal(leaves.length, cases.size, 'Every leaf needs its own authored case');
  const items = [], audio = new Map();
  const add = (collection, doc) => {
    const key = doc.seed_key;
    items.push({ collection, document: { _id: id(key), ...doc, status: 'PUBLISHED', isDeleted: false, revision: 0, seed_batch_id: 'context-coverage-2026-12-16', total_attempts: 0 } });
    if (['listening_question_responses', 'listening_conversations', 'listening_talks'].includes(collection)) {
      const questions = doc.questions || [{ question_index: 0, question_text: doc.transcript, options: doc.options, correct_answer: doc.correct_answer, explanation: doc.explanation, explanation_vi: doc.explanation_vi }];
      questions.forEach((q, i) => add('practice_items', {
        seed_key: `${key}_q${i}`, context_id: doc.context_id, cefr_level: doc.cefr_level, difficulty_level: doc.difficulty_level,
        domain: 'LISTENING', exercise_type: doc.exercise_type, question_type: 'MULTIPLE_CHOICE', listening_exercise_id: id(key), question_number: i,
        question_text_en: q.question_text, question_text_vi: q.question_text_vi || 'Nghe nội dung và chọn đáp án đúng.', grammar_knowledge_id: q.grammar_knowledge_id || doc.target_grammar_knowledge_ids[0],
        question_data: { options: q.options, correct_answer: q.correct_answer, explanation: q.explanation, explanation_vi: q.explanation_vi, question_index: i,
          ...(collection === 'listening_conversations' ? { conversation_id: id(key) } : collection === 'listening_talks' ? { talk_id: id(key) } : {}) },
      }));
    }
    return id(key);
  };
  function audioFor(turns) { const key = hash(JSON.stringify(turns)); if (!audio.has(key)) audio.set(key, { key, turns }); return key; }
  const infinitive = grammarFor(/^GERUND_INFINITIVE_BASIC$/), modal = grammarFor(/^MODALS_ADVICE_OBLIGATION$/), conjunction = grammarFor(/^CONNECTORS_PHRASAL$/), conditional = grammarFor(/^CONDITIONALS_ZERO_FIRST$/);
  const outcomes = [];
  for (const context of leaves) {
    const [code, issue, action] = cases.get(context.code) || [];
    assert.equal(code, context.code); assert.ok(issue && action);
    const root = rootOf(context), level = technicalRoots.has(root.code) ? 'B2' : dailyRoots.has(root.code) ? 'A2' : 'B1';
    const common = { context_id: context._id, context_path: context.path || [], cefr_level: level, difficulty_level: level === 'A2' ? 'EASY' : level === 'B2' ? 'HARD' : 'MEDIUM' };
    const prefix = `cov_${code}`, issueSentence = `${cap(issue)}.`, actionSentence = `The agreed next step is to ${action}.`;
    const check = 'The person handling the request will confirm the outcome before marking it complete.';
    const body = `${issueSentence} ${actionSentence} ${check}`;
    const qs = [
      question(`${prefix}_detail`, 'Which problem is described in the case?', 'Vấn đề nào được nêu trong tình huống?', cap(issue) + '.', ['The request has already been fully resolved.', 'All the necessary details have already been confirmed.', 'No one has reported a problem.'], issueSentence, modal),
      question(`${prefix}_next`, 'What is the agreed next step?', 'Bước tiếp theo đã thống nhất là gì?', cap(action) + '.', ['Mark the request complete without checking.', 'Assume the missing information is correct.', 'Ignore the discrepancy and continue unchanged.'], actionSentence, infinitive, 'INFERENCE'),
      question(`${prefix}_closure`, 'When should the request be marked complete?', 'Khi nào nên đánh dấu yêu cầu đã hoàn tất?', 'After its outcome has been confirmed.', ['As soon as a request is received.', 'Before the agreed action is carried out.', 'Even if the result remains unknown.'], check, conjunction),
    ];
    function reading(type, content, questions, metadata = {}) {
      const key = `${prefix}_reading_${type}`;
      const passageId = add('reading_passages', { ...common, seed_key: key, title: `${context.name_en}: ${type === 'PART_6' ? 'complete the follow-up note' : type === 'INFO_MATCHING' ? 'match the case notes' : type === 'REAL_WORLD_TASK' ? 'choose a response plan' : 'read the case update'}`, title_vi: `${context.name_vi} — ${ { PART_6: 'hoàn thành ghi chú', PART_7: 'đọc cập nhật tình huống', INFO_MATCHING: 'ghép thông tin', REAL_WORLD_TASK: 'chọn phương án xử lý' }[type] }`, reading_type: type,
        content, content_summary: `Original fictional English-learning case about ${context.name_en.toLowerCase()}.`, source: 'LingoSphere original fictional learning cases', author: 'LingoSphere',
        word_count: words(content).length, estimated_reading_time_minutes: Math.max(1, Math.ceil(words(content).length / 100)), tags: [code, 'original-case', 'communication'], passage_metadata: metadata });
      questions.forEach((q, i) => add('practice_items', { ...common, ...q, seed_key: `${key}_q${i}`, domain: 'READING', passage_id: passageId, question_number: i + 1, vocabulary_ids: [] }));
    }
    reading('PART_7', `CASE UPDATE\n\n${body}`, qs);
    const completion = `${issueSentence} The agreed next step is [1] ${action}. We should confirm the result [2] we mark the request complete. A short note will help the next person [3] what has been done.`;
    const gapQs = [
      question(`${prefix}_p6_1`, 'Choose the word for blank [1].', 'Chọn từ cho chỗ trống [1].', 'to', ['for', 'of', 'by'], `"The next step is to ${action}" uses to followed by the base verb to identify the action.`, infinitive, 'TEXT_COMPLETION'),
      question(`${prefix}_p6_2`, 'Choose the word for blank [2].', 'Chọn từ cho chỗ trống [2].', 'before', ['unless', 'although', 'despite'], 'The outcome must be confirmed first; completion follows afterwards. "Before" expresses this order. "Despite" cannot introduce this finite clause.', conjunction, 'TEXT_COMPLETION'),
      question(`${prefix}_p6_3`, 'Choose the verb form for blank [3].', 'Chọn dạng động từ cho chỗ trống [3].', 'understand', ['understood', 'understands', 'understanding'], 'Help + object + base verb is grammatical here: "help the next person understand". The other forms cannot follow this construction.', infinitive, 'TEXT_COMPLETION'),
    ];
    reading('PART_6', completion, gapQs);
    const plans = [
      { id: 'A', title: 'Plan A', subtitle: 'Act and verify', tags: ['follow-up'], details: { Action: cap(action) + '.', Completion: 'Confirm the outcome before closing.' } },
      { id: 'B', title: 'Plan B', subtitle: 'Close immediately', tags: [], details: { Action: 'Make no further checks.', Completion: 'Close the request on receipt.' } },
      { id: 'C', title: 'Plan C', subtitle: 'Use an assumption', tags: [], details: { Action: 'Guess the missing details.', Completion: 'Do not ask for confirmation.' } },
      { id: 'D', title: 'Plan D', subtitle: 'Leave without follow-up', tags: [], details: { Action: 'Pass on the request without a record.', Completion: 'Leave responsibility unspecified.' } },
    ];
    const real = question(`${prefix}_rwt`, 'Which plan meets both requirements?', 'Phương án nào đáp ứng cả hai yêu cầu?', 'Plan A', ['Plan B', 'Plan C', 'Plan D'], `Only Plan A includes the stated action, "${action}", and confirmation before closing. Plan B skips action; Plan C guesses; Plan D leaves the follow-up unassigned.`, infinitive, 'TASK_CONSTRAINTS');
    reading('REAL_WORLD_TASK', `Your task: respond to the following fictional case.\n${issueSentence}\nChoose a plan that carries out the agreed action and confirms the outcome.`, [real], { scenario_title: context.name_en, scenario_description: body, requirements: [{ id: 'action', label: cap(action) + '.' }, { id: 'verify', label: check }], data_cards: plans, info_paragraphs: [] });
    const paragraphs = [ { key: 'A', title: 'Reported issue', text: issueSentence }, { key: 'B', title: 'Agreed response', text: actionSentence }, { key: 'C', title: 'Completion check', text: check }, { key: 'D', title: 'Handover record', text: 'Keep a brief written note of the agreed action and the confirmed outcome for the next person.' } ];
    const matchQs = [ ['Which note describes the reported problem?', 'Ghi chú nào nêu vấn đề ban đầu?', 'A', issueSentence], ['Which note states the next action?', 'Ghi chú nào nêu hành động tiếp theo?', 'B', actionSentence], ['Which note states the condition for closing?', 'Ghi chú nào nêu điều kiện hoàn tất?', 'C', check], ['Which note helps the next person follow the case?', 'Ghi chú nào hỗ trợ người tiếp nhận?', 'D', paragraphs[3].text] ].map(([q, vi, answer, evidence], i) => question(`${prefix}_im${i}`, q, vi, answer, 'ABCD'.split('').filter(k => k !== answer), `Paragraph ${answer}: "${evidence}". The other paragraphs have different functions.`, modal, 'INFO_MATCHING'));
    matchQs.forEach((q, i) => { q.question_data.options = paragraphs.map(p => ({ key: p.key, text: `[${p.key}] ${p.title}`, is_correct: p.key === 'ABCD'[i] })); q.question_data.correct_answer = 'ABCD'[i]; });
    reading('INFO_MATCHING', paragraphs.map(p => `[${p.key}] ${p.text}`).join('\n\n'), matchQs, { info_paragraphs: paragraphs, requirements: [], data_cards: [] });
    const rubric = { pronunciation: 20, fluency: 20, vocabulary: 15, grammar: 15, coherence: 10, content: 20 };
    const speakBase = { ...common, domain: 'SPEAKING', target_grammar_knowledge_ids: [modal, infinitive], rubric, preparation_time_seconds: 30, response_time_seconds: 60, max_score: 5, estimated_minutes: 3, expected_keywords: [], expected_structure: ['State the issue', 'Explain the action', 'Confirm the outcome'] };
    add('speaking_exercises', { ...speakBase, seed_key: `${prefix}_s_read`, title: `${context.name_en}: read a case update`, title_vi: `${context.name_vi} — đọc thành tiếng`, exercise_type: 'READ_ALOUD', source_text: body, prompt_text_en: 'Read the fictional case update aloud. Use clear pauses between the problem, action and follow-up.', prompt_text_vi: 'Đọc rõ tình huống bằng tiếng Anh; ngắt câu giữa vấn đề, hành động và bước xác nhận.' });
    add('speaking_exercises', { ...speakBase, seed_key: `${prefix}_s_answer`, title: `${context.name_en}: explain the next step`, title_vi: `${context.name_vi} — giải thích bước tiếp theo`, exercise_type: 'ANSWER_QUESTION', prompt_text_en: `Case: ${issueSentence} Explain the next step and how you would confirm completion. Suggested approach: ${action}.`, prompt_text_vi: `Đọc tình huống và giải thích hành động tiếp theo cùng cách xác nhận hoàn tất. Không chỉ đọc lại câu hỏi.`, source_text: `Suggested response: ${body}` });
    add('speaking_exercises', { ...speakBase, seed_key: `${prefix}_s_opinion`, title: `${context.name_en}: justify a response`, title_vi: `${context.name_vi} — trình bày quan điểm`, exercise_type: 'OPINION_RESPONSE', prompt_text_en: `${issueSentence} Would you ${action}, or proceed without clarification? Give a reason, describe one possible consequence and explain your final choice.`, prompt_text_vi: 'Chọn phương án, giải thích một lý do, một hệ quả có thể xảy ra và kết luận. Sử dụng dữ kiện trong tình huống.', source_text: `Suggested response: I would ${action}. The original issue is that ${issue}. Proceeding without clarification would leave that issue unresolved. I would explain my choice to the person involved and check the outcome before treating the matter as complete.` });
    const writingBase = { ...common, domain: 'WRITING', grammar_knowledge_id: modal, grading_standard: 'PRACTICAL', min_words: 60, max_words: 150, estimated_minutes: 10, rubric: { task_achievement: 30, vocabulary: 15, grammar: 20, coherence_cohesion: 20, naturalness: 10, register: 5 }, target_grammar_structures: ['should + base verb', 'to + base verb'], keywords: [] };
    const email = `Hello,\n\nI am writing about the following issue: ${issue}. I suggest that we ${action}. This would address the point that still needs clarification rather than leaving it unresolved. Please confirm whether this next step can be arranged. Once the action has been taken, please send a brief update about the result so that we can record the outcome accurately.\n\nThank you for your help.\nBest regards,\nAlex`;
    const opinion = `I would ${action}. The case states that ${issue}. In my view, it is better to address this specific point than to continue on an unconfirmed assumption. The proposed action provides a clear next step, although we should still check whether it resolves the original concern. I would therefore explain the plan, carry it out through the appropriate person, and confirm the result. A short written record would help anyone who needs to follow up later.`;
    add('writing_exercises', { ...writingBase, seed_key: `${prefix}_w_email`, title: `${context.name_en}: request a follow-up`, title_vi: `${context.name_vi} — viết thư đề nghị xử lý`, exercise_type: 'WRITE_EMAIL', prompt_text: `Reply to the message below. Acknowledge the issue, propose the agreed action and ask for confirmation. Write 60–150 words.`, prompt_text_vi: 'Viết thư hồi đáp 60–150 từ: ghi nhận vấn đề, đề xuất bước xử lý và yêu cầu xác nhận kết quả.', source_text: `Hello,\nWe need help with this case: ${issue}. The suggested next step is to ${action}. Could you explain how we should follow up?\nThank you.`, instruction_en: 'Use a greeting, a clear request and a polite closing. Do not invent facts about the outcome.', instruction_vi: 'Có lời chào, yêu cầu rõ ràng và kết thư lịch sự. Không tự khẳng định kết quả chưa được xác nhận.', reference_answer: email });
    add('writing_exercises', { ...writingBase, seed_key: `${prefix}_w_opinion`, title: `${context.name_en}: explain your decision`, title_vi: `${context.name_vi} — viết đoạn giải thích lựa chọn`, exercise_type: 'EXPRESS_OPINION', prompt_text: `${issueSentence} Is it better to ${action} or continue without clarifying the issue? State your choice, support it with the case details and explain a possible limitation. Write 60–150 words.`, prompt_text_vi: 'Viết 60–150 từ: chọn cách xử lý, dùng dữ kiện trong tình huống để giải thích và nêu một hạn chế hoặc điều cần xác nhận.', instruction_en: 'Organise the response around a position, supporting evidence and a conclusion.', instruction_vi: 'Sắp xếp đoạn viết theo quan điểm, căn cứ và kết luận.', reference_answer: opinion });
    const p2q = `What should we do next when ${issue}?`;
    const p2options = makeOptions(`We should ${action}.`, ['The outcome has already been confirmed.', 'There is no need to follow up.'], `${prefix}_p2`);
    const p2audio = audioFor([{ voice: 'FEMALE', text: `${p2q} A. ${p2options.options[0].text} B. ${p2options.options[1].text} C. ${p2options.options[2].text}` }]);
    const listenBase = { ...common, domain: 'LISTENING', target_grammar_knowledge_ids: [modal, infinitive] };
    add('listening_question_responses', { ...listenBase, seed_key: `${prefix}_l_p2`, title: `${context.name_en}: choose a response`, title_vi: `${context.name_vi} — nghe và chọn lời đáp`, exercise_type: 'QUESTION_RESPONSE', toeic_part: 2, question_type: 'WH', transcript: p2q, ...p2options, explanation: `The question asks for the next action: "${action}". The other responses wrongly claim closure or remove the need for follow-up.`, explanation_vi: `Câu hỏi yêu cầu hành động tiếp theo: "${action}". Hai câu còn lại khẳng định đã xong hoặc bỏ qua bước xử lý.`, settings: { audio_mode: 'FULL_AUDIO', allow_replay: true, replay_limit: 3, time_per_question: 15 }, _audio: p2audio });
    const turns = [{ voice: 'MALE', text: `Can you help with this case? ${issueSentence}` }, { voice: 'FEMALE', text: `Yes. We should ${action}.` }, { voice: 'MALE', text: 'Should we mark it complete now, or wait for confirmation?' }, { voice: 'FEMALE', text: 'Wait until the outcome is confirmed, and keep a short note for the next person.' }];
    const p3audio = audioFor(turns);
    add('listening_conversations', { ...listenBase, seed_key: `${prefix}_l_p3`, title: `${context.name_en}: discuss a case`, title_vi: `${context.name_vi} — nghe hội thoại xử lý tình huống`, exercise_type: 'SHORT_CONVERSATION', toeic_part: 3, conversation_type: 'GENERAL', speaker_1: 'MALE', speaker_2: 'FEMALE', transcript: turns.map(t => `${t.voice === 'MALE' ? 'M' : 'W'}: ${t.text}`).join('\n'), questions: qs.map(listenQuestion), settings: { allow_replay: true, replay_limit: 3, time_per_question: 30, show_questions_before_audio: true }, _audio: p3audio });
    const talk = `Here is a follow-up briefing for our English practice case. ${body} Please make sure the action and the confirmed result are recorded clearly. This briefing describes a fictional situation for language practice.`;
    const p4audio = audioFor([{ voice: 'FEMALE', text: talk }]);
    add('listening_talks', { ...listenBase, seed_key: `${prefix}_l_p4`, title: `${context.name_en}: follow-up briefing`, title_vi: `${context.name_vi} — nghe thông báo theo dõi`, exercise_type: 'SHORT_TALK', toeic_part: 4, talk_type: 'ANNOUNCEMENT', speaker_gender: 'FEMALE', transcript: talk, questions: qs.map((q, i) => ({ ...listenQuestion(q, i), question_type: 'DETAIL' })), settings: { allow_replay: true, replay_limit: 3, time_per_question: 30 }, _audio: p4audio });
    // Reuse the exact recorded briefing for two different pronunciation tasks.
    // Reference audio and source text agree; these are not new independent cases.
    for (const type of ['REPEAT_AFTER_AUDIO', 'SHADOW_SPEAKING']) add('speaking_exercises', {
      ...speakBase, seed_key: `${prefix}_s_${type.toLowerCase()}`, exercise_type: type,
      title: `${context.name_en}: ${type === 'REPEAT_AFTER_AUDIO' ? 'listen and repeat' : 'shadow the briefing'}`,
      title_vi: `${context.name_vi} — ${type === 'REPEAT_AFTER_AUDIO' ? 'nghe và nhắc lại' : 'luyện nói đuổi'}`,
      source_text: talk,
      prompt_text_en: type === 'REPEAT_AFTER_AUDIO' ? 'Listen to the model recording. Pause after each sentence and repeat it, preserving its meaning and pronunciation.' : 'Listen once, then speak along just behind the model recording. Follow its rhythm, pauses and sentence stress.',
      prompt_text_vi: type === 'REPEAT_AFTER_AUDIO' ? 'Nghe mẫu, dừng sau từng câu và nhắc lại rõ ràng, đúng từ.' : 'Nghe một lần rồi nói đuổi ngay sau giọng mẫu, chú ý nhịp, khoảng ngắt và trọng âm câu.',
      _audio: p4audio,
    });
    const dictTurns = [{ voice: 'FEMALE', text: issueSentence }, { voice: 'FEMALE', text: actionSentence }];
    const dAudio = audioFor(dictTurns);
    const dKey = `${prefix}_l_dict`, dId = id(dKey);
    const settings = { easy: { hide_ratio: 0.2, blank_types: ['WORD'], show_first_letter: true, show_length: true, time_per_segment: 60, allow_replay: true, replay_limit: 3 }, medium: { hide_ratio: 0.5, blank_types: ['WORD'], show_first_letter: false, show_length: true, time_per_segment: 90, allow_replay: true, replay_limit: 2 }, hard: { hide_ratio: 1, blank_types: ['WORD'], show_first_letter: false, show_length: false, time_per_segment: 120, allow_replay: true, replay_limit: 1 } };
    add('listening_dictations', { ...listenBase, seed_key: dKey, title: `${context.name_en}: hear the missing words`, title_vi: `${context.name_vi} — nghe điền từ`, exercise_type: 'DICTATION', transcript: dictTurns.map(t => t.text).join('\n'), total_segments: 2, total_words: dictTurns.reduce((n, t) => n + t.text.split(/\s+/).length, 0), difficulty_settings: settings, settings: { show_transcript_after: true, show_answers_immediately: true, enable_hints: true, max_hints_per_segment: 3, playback_speeds: [0.75, 1, 1.25], default_playback_speed: 1 }, _audio: dAudio });
    let wordOffset = 0;
    dictTurns.forEach((turn, i) => {
      const tokens = [...turn.text.matchAll(/\S+/g)];
      const tokenIndex = tokens.findIndex((m, j) => j > 0 && /^[a-z]{4,}$/i.test(m[0]));
      assert.ok(tokenIndex >= 0, `No clean dictation word: ${code}`);
      const token = tokens[tokenIndex];
      add('dictation_segments', { seed_key: `${dKey}_seg${i}`, dictation_id: dId, segment_index: i, text: turn.text, speaker: 'FEMALE', word_count: tokens.length, total_blanks: 1, blanks: [{ blank_index: 0, global_index: wordOffset, blank_type: 'WORD', start_char: token.index, end_char: token.index + token[0].length, correct_answer: token[0], start_word: tokenIndex, end_word: tokenIndex, alternative_answers: [], is_key_word: true, difficulty_weight: 1, hints: { easy: [`First letter: ${token[0][0]}`] } }], _audio: dAudio, _segment: i });
      wordOffset++;
    });
    // Grammar topics are existing topics; adding contextual examples does not add
    // topics, change completion denominators, or modify unlocking conditions.
    const grammarQs = [
      question(`${prefix}_g_modal`, `Case: ${issueSentence}\nWe should ___ the next step clearly.`, 'Chọn dạng động từ sau động từ khuyết thiếu should.', 'explain', ['explains', 'explained', 'explaining'], 'Should is followed by the base form of the verb: should explain. No -s, -ed or -ing ending is used in this construction.', modal, 'MODAL_VERBS'),
      question(`${prefix}_g_purpose`, `Case: ${issueSentence}\nThe next step is ___ ${action}.`, 'Chọn từ để hoàn thành cấu trúc nêu bước tiếp theo.', 'to', ['for', 'of', 'by'], `The infinitive phrase "to ${action}" identifies the next action. The alternatives require a different construction.`, infinitive, 'GERUNDS_INFINITIVES'),
      question(`${prefix}_g_sequence`, `Case: ${issueSentence}\nIf the issue happens again, we ___ check the details before proceeding.`, 'Chọn từ hoàn thành câu điều kiện loại một: if + hiện tại đơn, will + động từ nguyên mẫu.', 'will', ['had', 'did', 'would have'], 'The first conditional uses if + present simple and will + base verb for the future response. Had and did cannot precede the base verb this way; would have requires a past participle and a different conditional construction.', conditional, 'CONDITIONALS'),
    ];
    grammarQs.forEach(q => {
      const g = taxonomy.grammar.find(g => g._id === q.grammar_knowledge_id);
      add('practice_items', { ...common, ...q, domain: 'GRAMMAR', cefr_level: g.cefr_level, instruction_en: 'Choose the grammatically correct completion.', instruction_vi: 'Chọn phương án đúng ngữ pháp.' });
    });
    outcomes.push({ context_id: context._id, context_code: code, primary_cefr: level, original_case: body, case_count: 1, reading: 4, speaking: 5, writing: 2, listening: 4, grammar: 3 });
  }
  assert.equal(items.length, new Set(items.map(x => x.document.seed_key)).size);
  for (const { collection, document: d } of items) {
    if (collection === 'writing_exercises') assert.ok(words(d.reference_answer).length >= d.min_words && words(d.reference_answer).length <= d.max_words, d.seed_key);
    const questions = collection === 'practice_items' ? [d.question_data] : d.questions || (d.options ? [d] : []);
    for (const q of questions) { assert.equal(q.options.filter(o => o.is_correct).length, 1, d.seed_key); assert.ok(q.options.find(o => o.key === q.correct_answer)?.is_correct, d.seed_key); assert.equal(new Set(q.options.map(o => o.text)).size, q.options.length, d.seed_key); }
  }
  return { version: 1, batch: 'context-coverage-2026-12-16', items, audio: [...audio.values()], coverage: outcomes,
    limitations: ['One original case per leaf, used for distinct language tasks; this is not 15 independent cases per CEFR level.', 'Primary CEFR coverage does not imply every context-level-type combination is complete.', 'Picture tasks require separately reviewed real visual assets and are not generated by this package.', 'New Speaking SHORT_DIALOGUE cases cannot use local voices under the current strict neural-voice provenance policy; no provenance is forged and no AI voice settings are changed.'] };
}
module.exports = { build, taxonomy, id, hash };
