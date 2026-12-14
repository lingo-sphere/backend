const { storeMedia, lookupMedia } = require('../apps/media-service/maintenance/managed-media-client.cjs');
/**
 * @file migrate-grammar-tips-images-to-r2.ts
 * @description Tải toàn bộ ảnh minh họa của 44 Chủ điểm ngữ pháp và 9 Bộ Tips TOEIC từ Unsplash,
 * upload lên Cloudflare R2 bucket và cập nhật đường dẫn tương đối chuẩn vào MongoDB.
 */

import dns from 'dns';
dns.setServers(['8.8.8.8', '1.1.1.1']);
import * as dotenv from 'dotenv';
dotenv.config();

import axios from 'axios';
import { MongoClient } from 'mongodb';
import { GRAMMAR_POINTS_44_DATA } from '../db/seeds/grammar-points-44.seed';
import { TOEIC_TIPS_DATA } from '../db/seeds/toeic-tips.seed';

async function main() {
  const vocabularyUri = process.env.MONGODB_URI_VOCABULARY;
  if (!vocabularyUri) {
    console.error('❌ Missing MONGODB_URI_VOCABULARY');
    process.exit(1);
  }

  const client = new MongoClient(vocabularyUri);
  await client.connect();
  console.log(' Connected to MongoDB (vocabulary_db)...');

  const db = client.db();
  const grammarCol = db.collection('grammar_points');
  const toeicTipsCol = db.collection('toeic_tips');

  // =========================================================================
  // 1. MIGRATE 44 GRAMMAR POINTS IMAGES TO R2
  // =========================================================================
  console.log('\n--- 1. MIGRATING 44 GRAMMAR POINTS IMAGES TO R2 ---');
  let grammarSuccess = 0;

  for (let i = 0; i < GRAMMAR_POINTS_44_DATA.length; i++) {
    const item = GRAMMAR_POINTS_44_DATA[i];
    const slug = item.slug;
    const originalUrl = item.image_url;

    if (!originalUrl || !originalUrl.startsWith('http')) {
      console.log(`[${i + 1}/44] ⏭️ Skipping ${slug} (no external url)`);
      continue;
    }

    let storageKey = `vocabulary/grammar/${slug}.jpg`;
    let relativeFilePath = `/${storageKey}`;

    try {
      console.log(`[${i + 1}/44] 📥 Downloading image for: ${slug}...`);
      const response = await axios.get(originalUrl, {
        responseType: 'arraybuffer',
        timeout: 20000,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
        },
      });

      const buffer = Buffer.from(response.data);

      console.log(`   ☁️ Uploading to R2: ${storageKey} (${(buffer.length / 1024).toFixed(1)} KB)...`);
      const media = await storeMedia({ folder: storageKey.slice(0, storageKey.lastIndexOf('/')), filename: storageKey.split('/').pop(),
        mime_type: 'image/jpeg', buffer });
      storageKey = media.storage_key;
      relativeFilePath = storageKey;

      // Cập nhật MongoDB
      await grammarCol.updateOne(
        { slug },
        {
          $set: {
            image_url: relativeFilePath,
            updated_at: new Date(),
          },
        }
      );

      // Cập nhật in-memory object để tiện export hoặc kiểm tra
      item.image_url = relativeFilePath;

      grammarSuccess++;
      console.log(`   ✅ [Updated DB] ${slug} -> ${relativeFilePath}`);
    } catch (err: any) {
      console.error(`   ❌ Failed for ${slug}:`, err.message || err);
    }
  }

  // =========================================================================
  // 2. MIGRATE 9 TOEIC TIPS IMAGES TO R2
  // =========================================================================
  console.log('\n--- 2. MIGRATING 9 TOEIC TIPS IMAGES TO R2 ---');
  let tipsSuccess = 0;

  for (let i = 0; i < TOEIC_TIPS_DATA.length; i++) {
    const tip = TOEIC_TIPS_DATA[i];
    const originalUrl = tip.image_url;
    const partKey = tip.part ? tip.part.toLowerCase().replace('_', '-') : tip.skill.toLowerCase();
    let storageKey = `vocabulary/toeic-tips/${partKey}.jpg`;
    let relativeFilePath = `/${storageKey}`;

    if (!originalUrl || !originalUrl.startsWith('http')) {
      console.log(`[${i + 1}/9] ⏭️ Skipping tip ${tip.title} (no external url)`);
      continue;
    }

    try {
      console.log(`[${i + 1}/9] 📥 Downloading image for Tip: ${tip.title}...`);
      const response = await axios.get(originalUrl, {
        responseType: 'arraybuffer',
        timeout: 20000,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
        },
      });

      const buffer = Buffer.from(response.data);

      console.log(`   ☁️ Uploading to R2: ${storageKey} (${(buffer.length / 1024).toFixed(1)} KB)...`);
      const media = await storeMedia({ folder: storageKey.slice(0, storageKey.lastIndexOf('/')), filename: storageKey.split('/').pop(),
        mime_type: 'image/jpeg', buffer });
      storageKey = media.storage_key;
      relativeFilePath = storageKey;

      await toeicTipsCol.updateOne(
        { title: tip.title },
        {
          $set: {
            image_url: relativeFilePath,
            updated_at: new Date(),
          },
        }
      );

      tip.image_url = relativeFilePath;

      tipsSuccess++;
      console.log(`   ✅ [Updated DB] ${tip.title} -> ${relativeFilePath}`);
    } catch (err: any) {
      console.error(`   ❌ Failed for tip ${tip.title}:`, err.message || err);
    }
  }

  await client.close();

  console.log('\n🎉 ==========================================');
  console.log(`🎉 MIGRATION FINISHED!`);
  console.log(`   Grammar Points uploaded: ${grammarSuccess}/44`);
  console.log(`   TOEIC Tips uploaded: ${tipsSuccess}/9`);
  console.log('🎉 ==========================================\n');
}

main().catch((err) => {
  console.error('Fatal error during R2 migration:', err);
  process.exit(1);
});

