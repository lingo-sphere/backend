// Kịch bản di chuyển và chuẩn hóa đường dẫn media tuyệt đối sang tương đối trong MongoDB.

import path from 'path';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { S3Client, HeadObjectCommand } from '@aws-sdk/client-s3';
import { normalizeToRelativePath } from '../libs/common/src/utils/file-path.util';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

interface MigrationTarget {
  dbEnvKey: string;
  dbName: string;
  collection: string;
  fields?: string[];
  arrayFields?: { arrayPath: string; subFields: string[] }[];
}

const TARGETS: MigrationTarget[] = [
  {
    dbEnvKey: 'MONGODB_URI_MEDIA',
    dbName: 'media_db',
    collection: 'media_files',
    fields: ['file_path', 'thumbnail_url'],
  },
  {
    dbEnvKey: 'MONGODB_URI_COURSE',
    dbName: 'course_db',
    collection: 'courses',
    fields: [
      'thumbnail_url',
      'document_url',
      'final_test_audio_url',
      'final_test_speaking_file_url',
      'final_test_writing_file_url',
      'author_avatar',
    ],
    arrayFields: [
      { arrayPath: 'final_test_questions', subFields: ['image_url', 'media_url', 'audio_url'] },
    ],
  },
  {
    dbEnvKey: 'MONGODB_URI_COURSE',
    dbName: 'course_db',
    collection: 'course_modules',
    fields: ['audio_url', 'test_audio_url', 'challenge_audio_url', 'theory_file_url'],
    arrayFields: [
      { arrayPath: 'challenge_questions', subFields: ['image_url', 'media_url', 'audio_url'] },
      { arrayPath: 'post_mini_questions', subFields: ['image_url', 'media_url', 'audio_url'] },
    ],
  },
  {
    dbEnvKey: 'MONGODB_URI_COURSE',
    dbName: 'course_db',
    collection: 'course_lessons',
    fields: ['video_url', 'audio_url', 'attachment_url', 'theory_file_url'],
  },
  {
    dbEnvKey: 'MONGODB_URI_COURSE',
    dbName: 'course_db',
    collection: 'lesson_questions',
    fields: ['audio_url', 'image_url'],
  },
  {
    dbEnvKey: 'MONGODB_URI_COURSE',
    dbName: 'course_db',
    collection: 'carts',
    arrayFields: [{ arrayPath: 'items', subFields: ['thumbnail_url'] }],
  },
  {
    dbEnvKey: 'MONGODB_URI_COURSE',
    dbName: 'course_db',
    collection: 'wishlists',
    arrayFields: [{ arrayPath: 'items', subFields: ['thumbnail_url'] }],
  },
  {
    dbEnvKey: 'MONGODB_URI_USER',
    dbName: 'user_db',
    collection: 'user_profiles',
    fields: ['avatar_url'],
  },
  {
    dbEnvKey: 'MONGODB_URI_EXAM',
    dbName: 'exam_db',
    collection: 'toeic_exams',
    fields: ['thumbnail_url', 'audio_url'],
    arrayFields: [{ arrayPath: 'questions', subFields: ['image_url', 'media_url', 'audio_url'] }],
  },
  {
    dbEnvKey: 'MONGODB_URI_EXAM',
    dbName: 'exam_db',
    collection: 'toeic_questions',
    fields: ['audio_url', 'image_url'],
  },
  {
    dbEnvKey: 'MONGODB_URI_EXAM',
    dbName: 'exam_db',
    collection: 'toeic_passages',
    fields: ['audio_url', 'image_url'],
  },
  {
    dbEnvKey: 'MONGODB_URI_PRACTICE',
    dbName: 'practice_db',
    collection: 'speaking_attempts',
    fields: ['audio_url', 'recording_storage_key'],
  },
  {
    dbEnvKey: 'MONGODB_URI_PRACTICE',
    dbName: 'practice_db',
    collection: 'user_speaking_profiles',
    fields: ['best_sample_audio_url'],
  },
  {
    dbEnvKey: 'MONGODB_URI_PROGRESS',
    dbName: 'progress_db',
    collection: 'course_test_sessions',
    arrayFields: [
      { arrayPath: 'raw_questions', subFields: ['image_url', 'media_url', 'audio_url'] },
    ],
  },
  {
    dbEnvKey: 'MONGODB_URI_PROGRESS',
    dbName: 'progress_db',
    collection: 'user_skill_submissions',
    fields: ['audio_url'],
  },
  {
    dbEnvKey: 'MONGODB_URI_VOCABULARY',
    dbName: 'vocabulary_db',
    collection: 'ipa_symbols',
    fields: ['audio_url'],
  },
  {
    dbEnvKey: 'MONGODB_URI_VOCABULARY',
    dbName: 'vocabulary_db',
    collection: 'vocabularies',
    fields: ['us', 'uk'],
  },
  {
    dbEnvKey: 'MONGODB_URI_VOCABULARY',
    dbName: 'vocabulary_db',
    collection: 'topics',
    fields: ['icon_url', 'cover_image_url'],
  },
  {
    dbEnvKey: 'MONGODB_URI_VOCABULARY',
    dbName: 'vocabulary_db',
    collection: 'flashcards',
    fields: ['audio_url', 'front_image', 'back_image'],
  },
  {
    dbEnvKey: 'MONGODB_URI_COMMUNITY',
    dbName: 'community_db',
    collection: 'chat_messages',
    fields: ['sender_avatar'],
    arrayFields: [{ arrayPath: 'attachments', subFields: ['url'] }],
  },
];

function isMediaUrlToNormalize(val: unknown): boolean {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  return (
    (trimmed.startsWith('http://') || trimmed.startsWith('https://')) &&
    (trimmed.includes('localhost') || trimmed.includes('127.0.0.1') || trimmed.includes('/media/stream/'))
  );
}

function deepNormalizeValue(val: any, pathPrefix = ''): { normalized: any; changed: boolean; paths: string[] } {
  if (val === null || val === undefined) {
    return { normalized: val, changed: false, paths: [] };
  }

  if (typeof val === 'string') {
    if (isMediaUrlToNormalize(val)) {
      const norm = normalizeToRelativePath(val);
      if (norm !== val) {
        return { normalized: norm, changed: true, paths: [pathPrefix] };
      }
    }
    return { normalized: val, changed: false, paths: [] };
  }

  if (Array.isArray(val)) {
    let hasArrayChanged = false;
    const allPaths: string[] = [];
    const newArr = val.map((item, idx) => {
      const itemRes = deepNormalizeValue(item, `${pathPrefix}.${idx}`);
      if (itemRes.changed) {
        hasArrayChanged = true;
        allPaths.push(...itemRes.paths);
        return itemRes.normalized;
      }
      return item;
    });
    return { normalized: newArr, changed: hasArrayChanged, paths: allPaths };
  }

  if (typeof val === 'object' && !(val instanceof mongoose.Types.ObjectId) && !(val instanceof Date)) {
    let hasObjChanged = false;
    const allPaths: string[] = [];
    const newObj: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val)) {
      const propPath = pathPrefix ? `${pathPrefix}.${k}` : k;
      const propRes = deepNormalizeValue(v, propPath);
      if (propRes.changed) {
        hasObjChanged = true;
        allPaths.push(...propRes.paths);
        newObj[k] = propRes.normalized;
      } else {
        newObj[k] = v;
      }
    }
    return { normalized: newObj, changed: hasObjChanged, paths: allPaths };
  }

  return { normalized: val, changed: false, paths: [] };
}

async function verifySampleWithR2(samples: string[]): Promise<void> {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  const bucketName = process.env.R2_BUCKET_NAME;

  if (!accountId || !accessKeyId || !secretAccessKey || !bucketName) {
    console.log('[R2 VERIFY] Không đủ thông tin cấu hình Cloudflare R2 để kiểm tra tệp tin.');
    return;
  }

  const s3Client = new S3Client({
    region: 'auto',
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
  });

  console.log(`\n=== KIỂM TRA TỒN TẠI TỆP TIN TRÊN CLOUDFLARE R2 (${samples.length} mẫu) ===`);
  for (const key of samples) {
    try {
      await s3Client.send(new HeadObjectCommand({ Bucket: bucketName, Key: key }));
      console.log(`  [R2 TỒN TẠI] key: "${key}"`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`  [R2 CẢNH BÁO] key: "${key}" - ${msg}`);
    }
  }
}

async function runMigration(): Promise<void> {
  const isExecute = process.argv.includes('--execute');
  const isDryRun = !isExecute;
  console.log(`Bắt đầu chuẩn hóa đường dẫn tệp tin sang đường dẫn tương đối (Chế độ: ${isDryRun ? 'DRY-RUN (Mô phỏng an toàn, không ghi DB)' : 'THỰC THI THẬT (Ghi đè DB)'})...\n`);

  let totalScanned = 0;
  let totalUpdated = 0;
  const collectedNormalizedKeys = new Set<string>();

  const groupedTargets = new Map<string, MigrationTarget[]>();
  for (const target of TARGETS) {
    const list = groupedTargets.get(target.dbEnvKey) || [];
    list.push(target);
    groupedTargets.set(target.dbEnvKey, list);
  }

  for (const [dbEnvKey, targets] of groupedTargets.entries()) {
    const uri = process.env[dbEnvKey];
    if (!uri) {
      console.warn(`[CẢNH BÁO] Không tìm thấy biến môi trường ${dbEnvKey}, bỏ qua các collection tương ứng.`);
      continue;
    }

    let connection: mongoose.Connection | null = null;
    try {
      connection = await mongoose.createConnection(uri).asPromise();
      const currentDbName = targets[0]?.dbName || dbEnvKey;
      console.log(`--- Đang xử lý Database: ${currentDbName} ---`);

      for (const target of targets) {
        const coll = connection.collection(target.collection);
        const cursor = coll.find({});
        let collectionScanned = 0;
        let collectionUpdated = 0;

        while (await cursor.hasNext()) {
          const doc = await cursor.next();
          if (!doc) continue;
          collectionScanned++;

          const updates: Record<string, unknown> = {};

          if (target.fields) {
            for (const field of target.fields) {
              const rawVal = doc[field];
              if (typeof rawVal === 'string' && rawVal.trim().length > 0 && isMediaUrlToNormalize(rawVal)) {
                const normalized = normalizeToRelativePath(rawVal);
                if (normalized && normalized !== rawVal) {
                  updates[field] = normalized;
                  collectedNormalizedKeys.add(normalized);
                }
              }
            }
          }

          if (target.arrayFields) {
            for (const { arrayPath, subFields } of target.arrayFields) {
              const arr = doc[arrayPath];
              if (Array.isArray(arr)) {
                let arrayChanged = false;
                const newArr = arr.map((item) => {
                  if (item && typeof item === 'object') {
                    let itemChanged = false;
                    const clonedItem = { ...item };
                    for (const subField of subFields) {
                      const val = clonedItem[subField];
                      if (typeof val === 'string' && isMediaUrlToNormalize(val)) {
                        const norm = normalizeToRelativePath(val);
                        if (norm && norm !== val) {
                          clonedItem[subField] = norm;
                          itemChanged = true;
                          collectedNormalizedKeys.add(norm);
                        }
                      }
                    }
                    if (itemChanged) {
                      arrayChanged = true;
                      return clonedItem;
                    }
                  }
                  return item;
                });
                if (arrayChanged) {
                  updates[arrayPath] = newArr;
                }
              }
            }
          }

          for (const [docKey, docVal] of Object.entries(doc)) {
            if (docKey === '_id' || updates[docKey] !== undefined) continue;
            if (target.fields?.includes(docKey)) continue;
            if (target.arrayFields?.some((af) => af.arrayPath === docKey)) continue;

            const deepRes = deepNormalizeValue(docVal, docKey);
            if (deepRes.changed) {
              updates[docKey] = deepRes.normalized;
            }
          }

          if (Object.keys(updates).length > 0) {
            collectionUpdated++;
            if (!isDryRun) {
              await coll.updateOne({ _id: doc._id }, { $set: updates });
            }
          }
        }

        console.log(`  Collection [${target.collection}]: quét ${collectionScanned} bản ghi, ${collectionUpdated} bản ghi ${isDryRun ? 'sẽ được chuẩn hóa' : 'đã cập nhật'}.`);
        totalScanned += collectionScanned;
        totalUpdated += collectionUpdated;
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[LỖI] Xử lý database thất bại: ${msg}`);
    } finally {
      if (connection) {
        await connection.close();
      }
    }
  }

  console.log(`\nHoàn tất! Tổng cộng đã quét: ${totalScanned} bản ghi | Cập nhật: ${totalUpdated} bản ghi.`);

  const sampleList = Array.from(collectedNormalizedKeys).slice(0, 10);
  if (sampleList.length > 0) {
    await verifySampleWithR2(sampleList);
  }
}

runMigration().catch((error) => {
  console.error('Lỗi thực thi migration:', error);
  process.exit(1);
});
