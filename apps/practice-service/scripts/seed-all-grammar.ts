/**
 * @file seed-all-grammar.ts
 * Master runner to seed comprehensive grammar and phrase topics across all 5 CEFR levels (A1 -> C1)
 * Exactly 6 questions per topic (satisfying system minimum constraints), with target_vocabularies.
 */

import * as dotenv from 'dotenv';
import path from 'path';

const envPath = path.join(__dirname, '..', '..', '..', '.env');
dotenv.config({ path: envPath });

import { fixDnsForAtlas } from '../../../libs/common/src/utils/dns-fix';
fixDnsForAtlas();

import { MongoClient, ObjectId } from 'mongodb';
import { A1_TOPICS } from './seed-data/a1-topics';
import { A2_TOPICS } from './seed-data/a2-topics';
import { B1_TOPICS } from './seed-data/b1-topics';
import { B2_TOPICS } from './seed-data/b2-topics';
import { C1_TOPICS } from './seed-data/c1-topics';
import { SeedTopic } from './seed-data/types';

const MONGODB_URI_PRACTICE = process.env.MONGODB_URI_PRACTICE || 'mongodb://nguyentannghi5722_db_user:dVTaA63t2DzGFnE4@cluster0.cdxxx1g.mongodb.net:27017/practice_db?appName=Cluster0';

async function main() {
  console.log('🚀 ========================================================');
  console.log('   LINGO-SPHERE MASTER GRAMMAR & PHRASE SEEDER (A1 -> C1)');
  console.log('🚀 ========================================================\n');

  const allTopicGroups: { level: string; topics: SeedTopic[] }[] = [
    { level: 'A1 - Beginner', topics: A1_TOPICS },
    { level: 'A2 - Elementary', topics: A2_TOPICS },
    { level: 'B1 - Intermediate', topics: B1_TOPICS },
    { level: 'B2 - Upper-Intermediate', topics: B2_TOPICS },
    { level: 'C1 - Advanced', topics: C1_TOPICS },
  ];

  // Validate topics and questions count before connecting
  let grandTotalTopics = 0;
  let grandTotalQuestions = 0;

  for (const group of allTopicGroups) {
    console.log(`📋 Kiểm tra nhóm [${group.level}]: ${group.topics.length} chủ điểm.`);
    for (const t of group.topics) {
      if (t.items.length !== 6) {
        console.warn(`   ⚠️ Cảnh báo: Chủ điểm ${t.code} có ${t.items.length} câu (kỳ vọng 6 câu)!`);
      }
      grandTotalTopics++;
      grandTotalQuestions += t.items.length;
    }
  }

  console.log(`\n📦 Tổng cộng chuẩn bị nạp: ${grandTotalTopics} chủ điểm, ${grandTotalQuestions} câu hỏi chuẩn.`);
  console.log(`🔌 Kết nối MongoDB Atlas: ${MONGODB_URI_PRACTICE.replace(/:\/\/[^@]+@/, '://***:***@')}...`);

  const client = new MongoClient(MONGODB_URI_PRACTICE);
  await client.connect();
  console.log('✅ Đã kết nối thành công tới practice_db!\n');

  const db = client.db('practice_db');
  const grammarCollection = db.collection('grammar_knowledge');
  const practiceItemsCollection = db.collection('practice_items');

  let insertedTopics = 0;
  let updatedTopics = 0;
  let insertedQuestions = 0;
  let updatedQuestions = 0;

  for (const group of allTopicGroups) {
    console.log(`\n▶️ === BẮT ĐẦU SEED CẤP ĐỘ: ${group.level} ===`);

    for (const topic of group.topics) {
      // 1. Upsert GrammarKnowledge topic
      const existingTopic = await grammarCollection.findOne({ code: topic.code });
      let grammarId: ObjectId;

      const topicDoc = {
        code: topic.code,
        name_en: topic.name_en,
        name_vi: topic.name_vi,
        category: topic.category,
        cefr_level: topic.cefr_level,
        structure_pattern: topic.structure_pattern,
        description_vi: topic.description_vi,
        path: ['Grammar', topic.category, topic.name_en],
        path_string: `Grammar > ${topic.category} > ${topic.name_en}`,
        status: 'ACTIVE',
        updated_at: new Date(),
      };

      if (existingTopic) {
        await grammarCollection.updateOne(
          { _id: existingTopic._id },
          { $set: topicDoc }
        );
        grammarId = existingTopic._id;
        updatedTopics++;
        console.log(`   🔄 Cập nhật chủ điểm: [${topic.cefr_level}] ${topic.name_vi} (${topic.code})`);
      } else {
        const insertRes = await grammarCollection.insertOne({
          ...topicDoc,
          usage_count: 0,
          created_at: new Date(),
        });
        grammarId = insertRes.insertedId;
        insertedTopics++;
        console.log(`   ➕ Tạo mới chủ điểm: [${topic.cefr_level}] ${topic.name_vi} (${topic.code})`);
      }

      // 2. Upsert each practice item
      for (const item of topic.items) {
        const existingItem = await practiceItemsCollection.findOne({
          question_text_en: item.question_text_en,
          grammar_knowledge_id: grammarId.toString(),
        });

        const itemDoc = {
          domain: 'GRAMMAR',
          question_type: item.question_type,
          exercise_type: item.exercise_type,
          question_text_en: item.question_text_en,
          question_text_vi: item.question_text_vi,
          instruction_en: item.instruction_en,
          instruction_vi: item.instruction_vi,
          question_data: item.question_data,
          grammar_knowledge_id: grammarId.toString(),
          cefr_level: topic.cefr_level,
          difficulty_level: item.difficulty_level || 'MEDIUM',
          target_vocabularies: item.target_vocabularies || [],
          vocabulary_ids: (item.target_vocabularies || []).map(v => v.vocabulary_id).filter(Boolean),
          total_attempts: 0,
          correct_count: 0,
          updated_at: new Date(),
        };

        if (existingItem) {
          await practiceItemsCollection.updateOne(
            { _id: existingItem._id },
            { $set: itemDoc }
          );
          updatedQuestions++;
        } else {
          await practiceItemsCollection.insertOne({
            ...itemDoc,
            created_at: new Date(),
          });
          insertedQuestions++;
        }
      }
    }
  }

  await client.close();

  console.log('\n========================================================');
  console.log('📊 BÁO CÁO TỔNG KẾT NẠP DỮ LIỆU NGỮ PHÁP & CỤM TỪ');
  console.log('========================================================');
  console.log(`🔹 Chủ điểm tạo mới:   ${insertedTopics}`);
  console.log(`🔹 Chủ điểm cập nhật:  ${updatedTopics}`);
  console.log(`🔹 Tổng chủ điểm:     ${insertedTopics + updatedTopics}`);
  console.log('--------------------------------------------------------');
  console.log(`🔸 Câu hỏi tạo mới:   ${insertedQuestions}`);
  console.log(`🔸 Câu hỏi cập nhật:  ${updatedQuestions}`);
  console.log(`🔸 Tổng câu hỏi:      ${insertedQuestions + updatedQuestions}`);
  console.log('========================================================');
  console.log('🎉 Nạp dữ liệu thành công mỹ mãn!\n');
}

main().catch(err => {
  console.error('❌ Lỗi khi thực thi seed script:', err);
  process.exit(1);
});
