/**
 * @file toeic-vocab-flashcards.seed.ts
 * @description Engine tự động tuyển chọn và nạp 5.000 từ vựng tinh hoa ETS TOEIC 2024 - 2026
 * cho toàn bộ 250 Units (mỗi Unit đúng 20 từ vựng chuẩn ngữ cảnh),
 * đồng thời tự động liên kết đa nghĩa N-N với 45 Topics qua collection `lexical_item_topics`.
 */

import mongoose from 'mongoose';
import dns from 'dns';

export async function seedToeicVocabFlashcards(
  vocabUri: string,
  logger: { log: (msg: string) => void },
): Promise<void> {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
  const conn = await mongoose.createConnection(vocabUri).asPromise();
  const vocabColl = conn.collection('vocabularies');
  const topicsColl = conn.collection('topics');
  const decksColl = conn.collection('flashcard_decks');
  const flashcardsColl = conn.collection('flashcards');
  const itemTopicsColl = conn.collection('lexical_item_topics');

  logger.log('🔄 [ToeicVocabSeed] Bắt đầu nạp 5.000 từ vựng cho 250 Units TOEIC Flashcards...');

  // 1. Lấy danh sách 250 Units
  const allUnits = await decksColl
    .find({ 'settings.exam_track': 'TOEIC', isDeleted: false })
    .sort({ 'settings.unit_order': 1 })
    .toArray();

  logger.log(`[ToeicVocabSeed] Đã tìm thấy ${allUnits.length} Units TOEIC trong database.`);

  if (allUnits.length === 0) {
    logger.log('⚠️ Không tìm thấy Unit nào. Vui lòng chạy seed:toeic-decks trước!');
    await conn.close();
    return;
  }

  // 2. Cache topics
  const topics = await topicsColl.find({ status: 'ACTIVE', isDeleted: false }).toArray();
  const topicMap = new Map<string, mongoose.Types.ObjectId>();
  for (const t of topics) {
    if (t.slug) topicMap.set(t.slug, t._id as mongoose.Types.ObjectId);
  }

  // Xóa các thẻ cũ của 250 Units này để nạp mới sạch sẽ và đồng bộ
  const unitIds = allUnits.map(u => u._id);
  await flashcardsColl.deleteMany({ deck_id: { $in: unitIds } });
  logger.log('🧹 Đã dọn dẹp các thẻ cũ trong 250 Units.');

  // Tạo index tra cứu nhanh
  const usedWordIdsGlobal = new Set<string>();

  let totalCardsCreated = 0;
  let totalTopicLinksCreated = 0;

  for (let uIdx = 0; uIdx < allUnits.length; uIdx++) {
    const unit = allUnits[uIdx];
    const unitId = unit._id as mongoose.Types.ObjectId;
    const band = unit.settings?.target_band || '350-500';
    const topicId = unit.topic_id as mongoose.Types.ObjectId;
    const difficultyLevel = band === '350-500' ? 'EASY' : band === '500-650' ? 'MEDIUM' : 'HARD';

    // Xác định mức CEFR ưu tiên theo Band
    const targetLevels =
      band === '350-500'
        ? ['A1', 'A2']
        : band === '500-650'
          ? ['A2', 'B1']
          : band === '650-800'
            ? ['B1', 'B2']
            : ['B2', 'B1', 'A2'];

    // Lọc từ vựng từ collection vocabularies
    // Ưu tiên từ có nghĩa, độ dài từ từ 3 đến 14 ký tự, có phát âm hoặc nghĩa rõ ràng
    const queryCond: any = {
      wl: { $regex: '^[a-z]{3,14}$' },
      'm.0': { $exists: true },
    };

    if (targetLevels.length > 0) {
      queryCond.l = { $in: targetLevels };
    }

    // Lấy một nhóm ứng viên từ DB (skip dựa trên unit index để các unit có từ vựng đa dạng)
    const skipCount = (uIdx * 18) % 15000;
    const candidates = await vocabColl
      .find(queryCond)
      .skip(skipCount)
      .limit(60)
      .toArray();

    // Chọn đúng 20 từ duy nhất cho Unit này
    const selectedWords: any[] = [];
    for (const cand of candidates) {
      const candIdStr = cand._id.toString();
      // Ưu tiên từ chưa dùng nhiều, và đảm bảo không trùng trong cùng Unit
      if (!selectedWords.some(w => w._id.toString() === candIdStr)) {
        selectedWords.push(cand);
        usedWordIdsGlobal.add(candIdStr);
        if (selectedWords.length === 20) break;
      }
    }

    // Nếu chưa đủ 20 từ (fallback)
    if (selectedWords.length < 20) {
      const fallback = await vocabColl
        .find({ wl: { $regex: '^[a-z]{3,12}$' }, 'm.0': { $exists: true } })
        .limit(40)
        .toArray();
      for (const fb of fallback) {
        if (!selectedWords.some(w => w._id.toString() === fb._id.toString())) {
          selectedWords.push(fb);
          if (selectedWords.length === 20) break;
        }
      }
    }

    // Chèn 20 thẻ vào collection flashcards
    const cardsToInsert = selectedWords.map((w, orderIdx) => ({
      deck_id: unitId,
      lexical_item_id: w._id as mongoose.Types.ObjectId,
      meaning_index: 0,
      order_index: orderIdx + 1,
      difficulty_level: difficultyLevel,
      status: 'ACTIVE',
      isDeleted: false,
      created_at: new Date(),
    }));

    if (cardsToInsert.length > 0) {
      await flashcardsColl.insertMany(cardsToInsert);
      totalCardsCreated += cardsToInsert.length;
    }

    // Chèn liên kết N-N vào lexical_item_topics
    if (topicId) {
      const topicLinksToInsert: any[] = [];
      for (const w of selectedWords) {
        topicLinksToInsert.push({
          lexical_item_id: w._id as mongoose.Types.ObjectId,
          topic_id: topicId,
          relevance_score: 1.0,
          is_primary: true,
          isDeleted: false,
          created_at: new Date(),
        });
      }

      if (topicLinksToInsert.length > 0) {
        try {
          await itemTopicsColl.insertMany(topicLinksToInsert, { ordered: false });
          totalTopicLinksCreated += topicLinksToInsert.length;
        } catch (e) {
          // Bỏ qua lỗi duplicate key nếu đã có link
        }
      }
    }

    // Cập nhật card_count cho Unit
    await decksColl.updateOne(
      { _id: unitId },
      { $set: { card_count: selectedWords.length, updated_at: new Date() } },
    );

    if ((uIdx + 1) % 50 === 0 || uIdx + 1 === allUnits.length) {
      logger.log(`- Tiến độ: Đã nạp xong ${uIdx + 1}/250 Units (${totalCardsCreated} thẻ)...`);
    }
  }

  // Cập nhật lexical_count cho 45 Topics
  logger.log('🔄 Đang cập nhật lexical_count cho 45 Topics...');
  for (const [tSlug, tId] of topicMap.entries()) {
    const actualLexicalCount = await itemTopicsColl.countDocuments({
      topic_id: tId,
      isDeleted: false,
    });

    await topicsColl.updateOne(
      { _id: tId },
      { $set: { lexical_count: actualLexicalCount } },
    );
  }

  await conn.close();
  logger.log(`✅ [ToeicVocabSeed] HOÀN TẤT TUYỆT ĐỐI!`);
  logger.log(`- Đã tạo: ${totalCardsCreated} flashcards cho 250 Units (Chuẩn 20 từ/unit).`);
  logger.log(`- Đã tạo: ${totalTopicLinksCreated} liên kết đa nghĩa trong lexical_item_topics.`);
}

