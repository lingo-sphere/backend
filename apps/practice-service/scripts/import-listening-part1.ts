/**
 * @file import-listening-part1.ts
 * =============================================================================
 * SCRIPT - IMPORT LISTENING PART 1 QUESTIONS
 * =============================================================================
 *
 * ENGLISH:
 *   Script to import Part 1 Listening questions (Picture Description).
 *   Uses TTS to generate audio and uploads to R2.
 *
 * VIETNAMESE:
 *   Script import câu hỏi Part 1 (Nhìn tranh nghe mô tả).
 *   Sử dụng TTS để tạo audio và upload lên R2.
 *
 * FLOW:
 *   1. Read image from local path
 *   2. Generate audio from transcript using TTS
 *   3. Upload image + audio to R2
 *   4. Save media reference in media_db
 *   5. Create ListeningExercise + PracticeItem in practice_db
 *
 * USAGE:
 *   npx ts-node apps/practice-service/scripts/import-listening-part1.ts
 *
 * REQUIREMENTS:
 *   - Piper TTS installed (see PIPER_PATH in .env)
 *   - FFmpeg installed for MP3 conversion
 *   - R2 credentials in .env
 *
 * =============================================================================
 */

import * as dotenv from 'dotenv';
import path from 'path';

// Load .env file - .env nằm trong thư mục backend
const envPath = path.join(__dirname, '..', '..', '..', '.env');
dotenv.config({ path: envPath });

// Fix DNS for MongoDB Atlas SRV connections
import { fixDnsForAtlas } from '../../../libs/common/src/utils/dns-fix';
fixDnsForAtlas();

import { MongoClient, Db } from 'mongodb';
import * as fs from 'fs';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { spawn } from 'child_process';
import { tmpdir } from 'os';
import { readFile, unlink } from 'fs/promises';

// ============================================================================
// CONFIGURATION
// ============================================================================

// MongoDB URIs (non srv for direct connection)
const MONGODB_URI_PRACTICE = process.env.MONGODB_URI_PRACTICE || 'mongodb://nguyentannghi5722_db_user:dVTaA63t2DzGFnE4@cluster0.cdxxx1g.mongodb.net:27017/practice_db?appName=Cluster0';
const MONGODB_URI_MEDIA = process.env.MONGODB_URI_MEDIA || 'mongodb://thebao657_db_user:mt3xbkWv6ZjOYWzY@cluster0.kvqzhqj.mongodb.net:27017/media_db?appName=Cluster0';

// R2 Configuration
const R2_ACCOUNT_ID = process.env.R2_ACCOUNT_ID || 'e390902fc03a7203e8e0d33b5a090aa4';
const R2_ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID || '98443a82526b164936f093ee3da07b99';
const R2_SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY || '1e5183a96e87ead8646ba986ad3ca4bb89236efd234e1c3ce613ada52b357326';
const R2_BUCKET_NAME = process.env.R2_BUCKET_NAME || 'vocabulary-storage';

// Piper TTS Configuration
const PIPER_PATH = process.env.PIPER_PATH || 'D:\\piper_windows_amd64\\piper\\piper.exe';
const TTS_MODEL_PATH = process.env.TTS_MODEL_PATH || path.join(__dirname, '..', '..', '..', 'libs', 'common', 'assets', 'tts-models', 'en_us', 'hfc_female', 'en_US-hfc_female-medium.onnx');

// ============================================================================
// INTERFACES
// ============================================================================

interface ListeningPart1Question {
  local_image_path: string;
  duration_seconds: number;
  transcript: string;
  question_text_en: string;
  question_text_vi: string;
  options: Array<{
    key: string;
    text: string;
    is_correct: boolean;
  }>;
  explanation: string;
  explanation_vi: string;
  difficulty_level?: 'EASY' | 'MEDIUM' | 'HARD';
  cefr_level?: 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';
  toeic_part?: number;
  context_code?: string; // Context code từ taxonomy (TRAIN_STATION, OFFICE_DESK, DOCK_PIER, REPAIR_WORK)
  context_id?: string;  // Context ID từ DB (sẽ resolve từ context_code)
}

interface ImportResult {
  image_media_id: string;
  audio_media_id: string;
  listening_exercise_id: string;
  practice_item_id: string;
  success: boolean;
  error?: string;
}

// ============================================================================
// R2 CLIENT
// ============================================================================

// Create R2 client lazily
let r2Client: S3Client | null = null;

function getR2Client(): S3Client {
  if (!r2Client) {
    r2Client = new S3Client({
      region: 'auto',
      endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: R2_ACCESS_KEY_ID,
        secretAccessKey: R2_SECRET_ACCESS_KEY,
      },
    });
  }
  return r2Client;
}

// ============================================================================
// TTS FUNCTIONS
// ============================================================================

/**
 * Generate audio from text using Piper TTS
 */
async function generateTTS(text: string): Promise<{ buffer: Buffer; durationMs: number } | null> {
  console.log(`   🔊 Generating TTS for: "${text.substring(0, 50)}..."`);

  const tempWavPath = path.join(tmpdir(), `tts_${Date.now()}.wav`);
  const tempMp3Path = path.join(tmpdir(), `tts_${Date.now()}.mp3`);

  try {
    // Generate WAV using Piper
    await new Promise<void>((resolve, reject) => {
      const piperProcess = spawn(PIPER_PATH, [
        '--model', TTS_MODEL_PATH,
        '--output_file', tempWavPath,
      ], {
        stdio: ['pipe', 'pipe', 'pipe',
        ],
      });

      piperProcess.stdin?.write(text);
      piperProcess.stdin?.end();

      piperProcess.on('close', (code) => {
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`Piper exited with code ${code}`));
        }
      });

      piperProcess.on('error', (err) => {
        reject(err);
      });
    });

    // Convert WAV to MP3 using FFmpeg
    await new Promise<void>((resolve, reject) => {
      const ffmpegProcess = spawn('ffmpeg', [
        '-y',
        '-i', tempWavPath,
        '-codec:a', 'libmp3lame',
        '-q:a', '2',
        '-ar', '44100',
        '-ac', '2',
        tempMp3Path,
      ], {
        stdio: ['pipe', 'pipe', 'pipe'],
      });

      ffmpegProcess.on('close', (code) => {
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`FFmpeg exited with code ${code}`));
        }
      });

      ffmpegProcess.on('error', (err) => {
        reject(err);
      });
    });

    // Read MP3 file
    const mp3Buffer = await readFile(tempMp3Path);

    // Estimate duration (rough: 1 second per ~16000 bytes at 128kbps)
    const durationMs = Math.round(mp3Buffer.length / 16000 * 1000);

    console.log(`   ✅ TTS generated: ${mp3Buffer.length} bytes, ~${durationMs}ms`);

    return { buffer: mp3Buffer, durationMs };
  } catch (error: any) {
    console.error(`   ❌ TTS Error: ${error.message}`);
    return null;
  } finally {
    // Cleanup temp files
    try { await unlink(tempWavPath); } catch { }
    try { await unlink(tempMp3Path); } catch { }
  }
}

// ============================================================================
// R2 UPLOAD FUNCTIONS
// ============================================================================

/**
 * Upload file to R2
 */
async function uploadToR2(buffer: Buffer, storageKey: string, contentType: string): Promise<string> {
  console.log(`   📤 Uploading to R2: ${storageKey} (${buffer.length} bytes)`);

  try {
    const client = getR2Client();
    await client.send(new PutObjectCommand({
      Bucket: R2_BUCKET_NAME,
      Key: storageKey,
      Body: buffer,
      ContentType: contentType,
    }));

    console.log(`   ✅ Uploaded: ${storageKey}`);
    return storageKey;
  } catch (error: any) {
    console.error(`   ❌ R2 Upload Error: ${error.message}`);
    throw error;
  }
}

// ============================================================================
// SCHEMAS - Không cần thiết khi dùng MongoClient trực tiếp
// ============================================================================

// ============================================================================
// IMPORT FUNCTIONS
// ============================================================================

/**
 * Upload image to R2 and create MediaFile record
 */
async function uploadImage(
  mediaDb: Db,
  localPath: string
): Promise<string> {
  if (!fs.existsSync(localPath)) {
    throw new Error(`Image file not found: ${localPath}`);
  }

  const filename = path.basename(localPath);
  const timestamp = Date.now();
  const storageKey = `practice/listening/image/${timestamp}-${filename}`;

  // Read image file
  const imageBuffer = await readFile(localPath);

  // Get image dimensions (basic)
  const width = 0;
  const height = 0;

  // Upload to R2
  await uploadToR2(imageBuffer, storageKey, 'image/jpeg');

  // Create MediaFile record in media_db
  const now = new Date();
  const mediaFile = await mediaDb.collection('media_files').insertOne({
    filename,
    storage_key: storageKey,
    file_path: `/${storageKey}`,
    mime_type: 'image/jpeg',
    file_size_bytes: imageBuffer.length,
    width,
    height,
    media_owner_type: 'SYSTEM',
    content_type: 'IMAGE',
    status: 'CONFIRMED',
    source: 'IMPORT_SCRIPT',
    created_at: now,
    updated_at: now,
  });

  return mediaFile.insertedId.toString();
}

/**
 * Generate audio and upload to R2, create MediaFile record
 */
async function uploadAudio(
  mediaDb: Db,
  transcript: string,
  durationSeconds: number
): Promise<string> {
  // Generate TTS audio
  const ttsResult = await generateTTS(transcript);
  if (!ttsResult) {
    throw new Error('Failed to generate TTS audio');
  }

  const now = new Date();
  const timestamp = Date.now();
  const storageKey = `practice/listening/audio/${timestamp}-part1.mp3`;

  // Upload to R2
  await uploadToR2(ttsResult.buffer, storageKey, 'audio/mpeg');

  // Create MediaFile record in media_db
  const mediaFile = await mediaDb.collection('media_files').insertOne({
    filename: `${timestamp}-part1.mp3`,
    storage_key: storageKey,
    file_path: `/${storageKey}`,
    mime_type: 'audio/mpeg',
    file_size_bytes: ttsResult.buffer.length,
    duration_seconds: durationSeconds || Math.round(ttsResult.durationMs / 1000),
    media_owner_type: 'SYSTEM',
    content_type: 'AUDIO',
    status: 'CONFIRMED',
    source: 'IMPORT_SCRIPT',
    created_at: now,
    updated_at: now,
  });

  return mediaFile.insertedId.toString();
}

/**
 * Import một câu hỏi Part 1
 */
async function importPart1Question(
  practiceDb: Db,
  mediaDb: Db,
  question: ListeningPart1Question
): Promise<ImportResult> {
  try {
    console.log(`\n📝 Question: ${question.question_text_en}`);

    // 1. Upload image
    let imageMediaId = '';
    if (question.local_image_path) {
      console.log(`\n📷 Processing image: ${question.local_image_path}`);
      imageMediaId = await uploadImage(mediaDb, question.local_image_path);
      console.log(`   🆔 Image Media ID: ${imageMediaId}`);
    }

    // 2. Generate and upload audio (optional - continue if TTS fails)
    let audioMediaId = '';
    console.log(`\n🎧 Processing audio...`);
    try {
      audioMediaId = await uploadAudio(mediaDb, question.transcript, question.duration_seconds);
      console.log(`   🆔 Audio Media ID: ${audioMediaId}`);
    } catch (audioError: any) {
      console.log(`   ⚠️ Audio generation failed: ${audioError.message}`);
      console.log(`   ⚠️ Skipping audio - you can add it later manually`);
    }

    // 3. Create ListeningExercise
    const now = new Date();
    const listeningExercise = await practiceDb.collection('listening_exercises').insertOne({
      title: `Part 1 - Q${Date.now().toString().slice(-4)}`,
      title_vi: question.question_text_vi,
      description: question.question_text_en,
      description_vi: question.question_text_vi,
      domain: 'LISTENING',
      exercise_type: 'PICTURE_DESCRIPTION',
      media_id: audioMediaId,
      duration_seconds: question.duration_seconds,
      transcript: question.transcript,
      difficulty_level: question.difficulty_level || 'MEDIUM',
      cefr_level: question.cefr_level || 'B1',
      status: 'PUBLISHED',
      created_at: now,
      updated_at: now,
    });
    console.log(`   📝 ListeningExercise ID: ${listeningExercise.insertedId}`);

    // 4. Create PracticeItem
    const practiceItem = await practiceDb.collection('practice_items').insertOne({
      domain: 'LISTENING',
      question_type: 'MULTIPLE_CHOICE',
      exercise_type: 'PICTURE_DESCRIPTION',
      question_text_en: question.question_text_en,
      question_text_vi: question.question_text_vi,
      instruction_en: 'Look at the picture and listen. Then choose the best answer.',
      instruction_vi: 'Nhìn tranh và nghe cẩn thận. Chọn đáp án đúng nhất.',
      question_data: {
        options: question.options.map(opt => ({
          key: opt.key,
          text: opt.text,
          is_correct: opt.is_correct
        })),
        explanation: question.explanation,
        explanation_vi: question.explanation_vi
      },
      listening_exercise_id: listeningExercise.insertedId.toString(),
      media_id: imageMediaId,
      difficulty_level: question.difficulty_level || 'MEDIUM',
      cefr_level: question.cefr_level || 'B1',
      context_id: question.context_id || undefined,
      status: 'PUBLISHED',
      created_at: now,
      updated_at: now,
    });
    console.log(`   📝 PracticeItem ID: ${practiceItem.insertedId}`);

    return {
      image_media_id: imageMediaId,
      audio_media_id: audioMediaId || 'PENDING',
      listening_exercise_id: listeningExercise.insertedId.toString(),
      practice_item_id: practiceItem.insertedId.toString(),
      success: true
    };
  } catch (error: any) {
    console.error(`   ❌ Error: ${error.message}`);
    return {
      image_media_id: '',
      audio_media_id: '',
      listening_exercise_id: '',
      practice_item_id: '',
      success: false,
      error: error.message
    };
  }
}

// ============================================================================
// SAMPLE QUESTIONS
// ============================================================================

const sampleQuestions: ListeningPart1Question[] = [
  // Question 1: Train station (test.png) → TRAIN_STATION
  {
    local_image_path: path.join(__dirname, 'test.png'),
    duration_seconds: 8,
    transcript: "A. He is standing on the train platform waiting for the train. B. He is sitting on the bench at the station. C. He is walking toward the exit. D. He is boarding the train.",
    question_text_en: "What is the man doing?",
    question_text_vi: "Người đàn ông đang làm gì?",
    options: [
      { key: 'A', text: 'He is standing on the train platform waiting for the train.', is_correct: true },
      { key: 'B', text: 'He is sitting on the bench at the station.', is_correct: false },
      { key: 'C', text: 'He is walking toward the exit.', is_correct: false },
      { key: 'D', text: 'He is boarding the train.', is_correct: false }
    ],
    explanation: "In the picture, the man is standing on the train platform. He is wearing a backpack and looking down the tracks, waiting for the train to arrive.",
    explanation_vi: "Trong tranh, người đàn ông đang đứng trên sân ga tàu. Anh ấy đeo ba lô và nhìn về phía đường ray, đang chờ tàu đến.",
    difficulty_level: 'EASY',
    cefr_level: 'A2',
    toeic_part: 1,
    context_id: '6ab02b0f25618c5b68834e48' // TRAIN_STATION
  },
  // Question 2: Woman on phone (test4.png) → OFFICE_DESK
  {
    local_image_path: path.join(__dirname, 'test4.png'),
    duration_seconds: 8,
    transcript: "A. The woman is talking on the phone at her desk. B. The woman is typing on her laptop. C. The woman is reading a document. D. The woman is drinking coffee.",
    question_text_en: "What is the woman doing?",
    question_text_vi: "Người phụ nữ đang làm gì?",
    options: [
      { key: 'A', text: 'She is talking on the phone at her desk.', is_correct: true },
      { key: 'B', text: 'She is typing on her laptop.', is_correct: false },
      { key: 'C', text: 'She is reading a document.', is_correct: false },
      { key: 'D', text: 'She is drinking coffee.', is_correct: false }
    ],
    explanation: "In the picture, the woman is smiling and talking on the phone at her office desk. There is a laptop and office supplies on the desk.",
    explanation_vi: "Trong tranh, người phụ nữ đang cười và nói chuyện điện thoại tại bàn làm việc văn phòng. Có laptop và đồ dùng văn phòng trên bàn.",
    difficulty_level: 'EASY',
    cefr_level: 'A2',
    toeic_part: 1,
    context_id: '6ab02b0f25618c5b68834e50' // OFFICE_DESK
  },
  // Question 3: Ship at harbor (test2.png) → DOCK_PIER
  {
    local_image_path: path.join(__dirname, 'test2.png'),
    duration_seconds: 8,
    transcript: "A. The ship is docked at the harbor. B. The ship is sailing on the open sea. C. The ship is being repaired in dry dock. D. The ship is loading cargo at the port.",
    question_text_en: "What is happening in the picture?",
    question_text_vi: "Chuyện gì đang xảy ra trong tranh?",
    options: [
      { key: 'A', text: 'The ship is docked at the harbor.', is_correct: true },
      { key: 'B', text: 'The ship is sailing on the open sea.', is_correct: false },
      { key: 'C', text: 'The ship is being repaired in dry dock.', is_correct: false },
      { key: 'D', text: 'The ship is loading cargo at the port.', is_correct: false }
    ],
    explanation: "In the picture, a large white ship is docked at the harbor. There are some people standing on the ship and a man in a coat standing on the pier. The gangway connects the ship to the dock.",
    explanation_vi: "Trong tranh, một con tàu lớn màu trắng đang neo đậu tại bến cảng. Có một vài người đứng trên tàu và một người đàn ông mặc áo khoác đứng trên bến. Có cầu nối từ tàu xuống bến.",
    difficulty_level: 'MEDIUM',
    cefr_level: 'B1',
    toeic_part: 1,
    context_id: '6ab02b0f25618c5b68834e2c' // DOCK_PIER
  },
  // Question 4: Worker fixing street sign (test3.png) → REPAIR_WORK
  {
    local_image_path: path.join(__dirname, 'test3.png'),
    duration_seconds: 8,
    transcript: "A. A worker is fixing a street sign from a bucket truck. B. A worker is painting the side of a building. C. A worker is trimming tree branches. D. A worker is cleaning the windows of a building.",
    question_text_en: "What is the worker doing?",
    question_text_vi: "Người công nhân đang làm gì?",
    options: [
      { key: 'A', text: 'A worker is fixing a street sign from a bucket truck.', is_correct: true },
      { key: 'B', text: 'A worker is painting the side of a building.', is_correct: false },
      { key: 'C', text: 'A worker is trimming tree branches.', is_correct: false },
      { key: 'D', text: 'A worker is cleaning the windows of a building.', is_correct: false }
    ],
    explanation: "In the picture, a worker is up in the bucket of a bucket truck, working on a street sign or light. Two other workers are standing on the street below, supervising.",
    explanation_vi: "Trong tranh, một công nhân đang ở trên thùng nâng của xe cẩu, đang sửa chữa bảng hiệu hoặc đèn đường. Hai công nhân khác đang đứng trên đường phía dưới giám sát.",
    difficulty_level: 'MEDIUM',
    cefr_level: 'B1',
    toeic_part: 1,
    context_id: '6ab02b0f25618c5b68834ee5' // REPAIR_WORK
  },
  // Question 5: Couple at coffee shop → CAFE (Level 1)
  {
    local_image_path: path.join(__dirname, 'test5.jpg'),
    duration_seconds: 10,
    transcript: "A. A couple is having coffee together at a cafe. B. A couple is having dinner at a restaurant. C. Two friends are studying at a library. D. A family is eating lunch at home.",
    question_text_en: "What are the people doing?",
    question_text_vi: "Mọi người đang làm gì?",
    options: [
      { key: 'A', text: 'A couple is having coffee together at a cafe.', is_correct: true },
      { key: 'B', text: 'A couple is having dinner at a restaurant.', is_correct: false },
      { key: 'C', text: 'Two friends are studying at a library.', is_correct: false },
      { key: 'D', text: 'A family is eating lunch at home.', is_correct: false }
    ],
    explanation: "In the picture, a couple is sitting at a wooden table in a cozy cafe. There are cups of coffee and a croissant on the table. The cafe has a rustic wooden interior with many other customers in the background, and a barista can be seen working at the counter. Large windows let in natural light, and there are menu boards on the wall behind the counter.",
    explanation_vi: "Trong tranh, một cặp đôi đang ngồi ở bàn gỗ trong một quán cà phê ấm cúng. Trên bàn có cốc cà phê và bánh sừng bò. Quán cà phê có nội thất gỗ mộc mạc với nhiều khách hàng khác ở phía sau, và có thể thấy một nhân viên pha chế đang làm việc tại quầy. Cửa sổ lớn để ánh sáng tự nhiên tràn vào, và có bảng menu treo trên tường phía sau quầy.",
    difficulty_level: 'MEDIUM',
    cefr_level: 'B1',
    toeic_part: 1,
    context_id: '6ab02b0f25618c5b68834df4' // CAFE (Level 1 - child of RESTAURANT_DINING)
  },
  {
    local_image_path: path.join(__dirname, 'test6.jpg'),
    duration_seconds: 10,
    transcript: "A. People are drinking coffee at a cafe. B. People are eating dinner at a restaurant. C. People are waiting for a bus at a station. D. People are shopping at a market.",
    question_text_en: "What are the people doing?",
    question_text_vi: "Mọi người đang làm gì?",
    options: [
      {
        key: 'A',
        text: 'People are drinking coffee at a cafe.',
        is_correct: true
      },
      {
        key: 'B',
        text: 'People are eating dinner at a restaurant.',
        is_correct: false
      },
      {
        key: 'C',
        text: 'People are waiting for a bus at a station.',
        is_correct: false
      },
      {
        key: 'D',
        text: 'People are shopping at a market.',
        is_correct: false
      }
    ],

    explanation: "In the picture, several people are sitting at tables and drinking coffee at a busy cafe. Some customers are talking with each other, while others are enjoying their drinks. A cafe worker can be seen preparing coffee near the counter. The cafe is located along a busy pedestrian street with many tables and customers outside.",

    explanation_vi: "Trong tranh, nhiều người đang ngồi tại các bàn và uống cà phê trong một quán cà phê đông khách. Một số khách đang trò chuyện với nhau, trong khi những người khác đang thưởng thức đồ uống. Có thể thấy một nhân viên quán cà phê đang pha chế gần quầy. Quán nằm dọc theo một con phố dành cho người đi bộ đông đúc với nhiều bàn và khách hàng ở bên ngoài.",

    difficulty_level: 'MEDIUM',

    cefr_level: 'B1',

    toeic_part: 1,

    context_id: '6ab02b0f25618c5b68834df4' // CAFE (Level 1 - child of RESTAURANT_DINING)
  },
  {
    local_image_path: path.join(__dirname, 'test7.jpg'),

    duration_seconds: 10,

    transcript: "A. A man is ordering a cup of coffee at the counter. B. A man is working behind the coffee counter. C. A man is sitting at a table and reading a menu. D. A man is washing dishes in the kitchen.",

    question_text_en: "What is the man doing?",

    question_text_vi: "Người đàn ông đang làm gì?",

    options: [
      {
        key: 'A',
        text: 'A man is ordering a cup of coffee at the counter.',
        is_correct: true
      },
      {
        key: 'B',
        text: 'A man is working behind the coffee counter.',
        is_correct: false
      },
      {
        key: 'C',
        text: 'A man is sitting at a table and reading a menu.',
        is_correct: false
      },
      {
        key: 'D',
        text: 'A man is washing dishes in the kitchen.',
        is_correct: false
      }
    ],

    explanation: "In the picture, a man is standing at the coffee counter and interacting with a barista. He appears to be ordering or paying for a cup of coffee while the barista prepares the drink. A coffee machine, cups, and a menu board can be seen behind the counter.",

    explanation_vi: "Trong tranh, một người đàn ông đang đứng tại quầy cà phê và trao đổi với nhân viên pha chế. Anh ấy có vẻ đang gọi hoặc thanh toán cho một cốc cà phê trong khi nhân viên pha chế chuẩn bị đồ uống. Phía sau quầy có máy pha cà phê, các cốc và bảng thực đơn.",

    difficulty_level: 'MEDIUM',

    cefr_level: 'B1',

    toeic_part: 1,

    context_id: '6ab02b0f25618c5b68834e5c' // CAFE (Level 1 - child of RESTAURANT_DINING)
  },
  {
    local_image_path: path.join(__dirname, 'test8.jpg'),

    duration_seconds: 10,

    transcript: "A. A woman is drinking coffee while working on a laptop. B. A woman is preparing coffee behind the counter. C. A woman is ordering food at a restaurant. D. A woman is reading a newspaper at an outdoor table.",

    question_text_en: "What is the woman doing?",

    question_text_vi: "Người phụ nữ đang làm gì?",

    options: [
      {
        key: 'A',
        text: 'A woman is drinking coffee while working on a laptop.',
        is_correct: true
      },
      {
        key: 'B',
        text: 'A woman is preparing coffee behind the counter.',
        is_correct: false
      },
      {
        key: 'C',
        text: 'A woman is ordering food at a restaurant.',
        is_correct: false
      },
      {
        key: 'D',
        text: 'A woman is reading a newspaper at an outdoor table.',
        is_correct: false
      }
    ],

    explanation: "In the picture, a woman is sitting at a table near a large window in a cafe. She is drinking a cup of coffee while using a laptop. A notebook and a smartphone are also on the table in front of her.",

    explanation_vi: "Trong tranh, một người phụ nữ đang ngồi tại một chiếc bàn gần cửa sổ trong quán cà phê. Cô ấy đang uống một tách cà phê trong khi sử dụng máy tính xách tay. Một quyển sổ và điện thoại thông minh cũng được đặt trên bàn trước mặt cô ấy.",

    difficulty_level: 'MEDIUM',

    cefr_level: 'B1',

    toeic_part: 1,

    context_id: '6ab02b0f25618c5b68834df4' // CAFE
  },
  {
    local_image_path: path.join(__dirname, 'test9.jpg'),

    duration_seconds: 10,

    transcript: "A. A man is receiving a cup of coffee from a barista. B. A man is washing cups behind the counter. C. A man is sitting at a table and drinking coffee. D. A man is carrying a tray of food to a table.",

    question_text_en: "What is the man doing?",

    question_text_vi: "Người đàn ông đang làm gì?",

    options: [
      {
        key: 'A',
        text: 'A man is receiving a cup of coffee from a barista.',
        is_correct: true
      },
      {
        key: 'B',
        text: 'A man is washing cups behind the counter.',
        is_correct: false
      },
      {
        key: 'C',
        text: 'A man is sitting at a table and drinking coffee.',
        is_correct: false
      },
      {
        key: 'D',
        text: 'A man is carrying a tray of food to a table.',
        is_correct: false
      }
    ],

    explanation: "In the picture, a man is standing at the cafe counter and receiving a cup of coffee from a barista. Several other takeaway cups are placed on the counter, and the barista is standing behind the coffee counter.",

    explanation_vi: "Trong tranh, một người đàn ông đang đứng tại quầy cà phê và nhận một cốc cà phê từ nhân viên pha chế. Một số cốc mang đi khác được đặt trên quầy, trong khi nhân viên pha chế đang đứng phía sau quầy cà phê.",

    difficulty_level: 'MEDIUM',

    cefr_level: 'B1',

    toeic_part: 1,

    context_id: '6ab02b0f25618c5b68834df4' // CAFE
  },
  {
    local_image_path: path.join(__dirname, 'test10.jpg'),

    duration_seconds: 10,

    transcript: "A. A man is reading a newspaper at an outdoor cafe table. B. A man is watering plants outside a cafe. C. A man is ordering coffee at the counter. D. A man is carrying chairs into the cafe.",

    question_text_en: "What is the man doing?",

    question_text_vi: "Người đàn ông đang làm gì?",

    options: [
      {
        key: 'A',
        text: 'A man is reading a newspaper at an outdoor cafe table.',
        is_correct: true
      },
      {
        key: 'B',
        text: 'A man is watering plants outside a cafe.',
        is_correct: false
      },
      {
        key: 'C',
        text: 'A man is ordering coffee at the counter.',
        is_correct: false
      },
      {
        key: 'D',
        text: 'A man is carrying chairs into the cafe.',
        is_correct: false
      }
    ],

    explanation: "In the picture, a man is sitting alone at an outdoor cafe table and reading a newspaper. A cup of coffee is on the table beside him, and several empty tables and chairs are arranged around the outdoor seating area.",

    explanation_vi: "Trong tranh, một người đàn ông đang ngồi một mình tại bàn ngoài trời của quán cà phê và đọc báo. Một tách cà phê được đặt trên bàn bên cạnh anh ấy, xung quanh là nhiều bàn và ghế trống được bố trí trong khu vực ngồi ngoài trời.",

    difficulty_level: 'MEDIUM',

    cefr_level: 'B1',

    toeic_part: 1,

    context_id: '6ab02b0f25618c5b68834df4' // CAFE
  }
];

// ============================================================================
// MAIN
// ============================================================================

async function main() {
  console.log('🎧 ============================================');
  console.log('   IMPORT LISTENING PART 1');
  console.log('🎧 ============================================\n');

  console.log('📋 Configuration:');
  console.log(`   R2 Bucket: ${R2_BUCKET_NAME}`);
  console.log(`   Piper: ${PIPER_PATH}`);
  console.log(`   TTS Model: ${TTS_MODEL_PATH}`);
  console.log('');

  // Connect to databases using MongoClient
  console.log('📦 Connecting to databases...\n');

  const practiceClient = new MongoClient(MONGODB_URI_PRACTICE);
  const mediaClient = new MongoClient(MONGODB_URI_MEDIA);

  await practiceClient.connect();
  await mediaClient.connect();

  const practiceDb = practiceClient.db();
  const mediaDb = mediaClient.db();

  console.log('   ✅ Connected to practice_db');
  console.log('   ✅ Connected to media_db\n');

  // Import questions
  console.log('📥 Importing questions...\n');

  let successCount = 0;
  let failCount = 0;

  for (const question of sampleQuestions) {
    const result = await importPart1Question(practiceDb, mediaDb, question);
    if (result.success) {
      successCount++;
    } else {
      failCount++;
    }
  }

  // Close connections
  await Promise.all([
    practiceClient.close(),
    mediaClient.close(),
  ]);

  // Summary
  console.log('\n📊 ============================================');
  console.log('   IMPORT SUMMARY');
  console.log('📊 ============================================');
  console.log(`   Total:    ${sampleQuestions.length}`);
  console.log(`   Success:  ${successCount}`);
  console.log(`   Failed:   ${failCount}`);
  console.log('📊 ============================================\n');

  console.log('👋 Done!');
}

main().catch(console.error);
