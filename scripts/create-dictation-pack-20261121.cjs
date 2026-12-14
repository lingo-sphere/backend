const { storeMedia, lookupMedia } = require('../apps/media-service/maintenance/managed-media-client.cjs');
/* Author, synthesize, validate and publish the four explicitly requested dictations.
 * node scripts/create-dictation-pack-20261121.cjs [--publish | --verify]
 * Only Edge Read Aloud is used. No Azure subscription or paid fallback is used.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const mongoose = require('mongoose');
const { S3Client, GetObjectCommand } = require('@aws-sdk/client-s3');
const { MsEdgeTTS, OUTPUT_FORMAT } = require('msedge-tts');
const { EJSON } = require('bson');
require('dns').setServers(['8.8.8.8', '1.1.1.1']);
const root = path.resolve(__dirname, '..');
require('dotenv').config({ path: path.join(root, '.env'), quiet: true });
const env = { ...require('dotenv').parse(fs.readFileSync(path.join(root, '.env'))), ...process.env };
const out = path.resolve(root, '../../out/dictation_pack_20261121');
const content = JSON.parse(fs.readFileSync(path.join(__dirname, 'data/dictation-authored-pack-20261121.json'), 'utf8'));
const voice = 'en-US-JennyNeural';
const batch = 'DICTATION_AUTHORED_20261121_V1';
const ffmpeg = env.FFMPEG_PATH || 'D:/ffmpeg/bin/ffmpeg.exe';
const ffprobe = 'D:/ffmpeg/bin/ffprobe.exe';
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const write = (file, data) => fs.writeFileSync(file, JSON.stringify(data, null, 2));
const duration = file => Number(JSON.parse(execFileSync(ffprobe, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'json', file], { encoding: 'utf8', windowsHide: true })).format.duration);
const runFF = args => execFileSync(ffmpeg, ['-nostdin', '-y', '-hide_banner', '-loglevel', 'error', ...args], { windowsHide: true, timeout: 45000 });
const assert = (ok, message) => { if (!ok) throw new Error(message); };
const wordMatches = text => [...text.matchAll(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g)];
const escapeXml = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
async function pool(items, worker, concurrency = 3) {
  let index = 0;
  const results = [];
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (index < items.length) { const i = index++; results[i] = await worker(items[i], i); }
  }));
  return results;
}
async function synthesize(text, file) {
  const textHash = sha(Buffer.from(voice + '\n' + text));
  const stamp = file + '.json';
  if (fs.existsSync(file) && fs.existsSync(stamp) && read(stamp).text_hash === textHash && duration(file) > 1) return;
  for (let attempt = 0; attempt < 3; attempt++) {
    const tts = new MsEdgeTTS({ connectionTimeoutMs: 15000, synthesisTimeoutMs: 25000 });
    let timer;
    try {
      const audio = await Promise.race([
        (async () => {
          await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
          const { audioStream } = tts.toStream(escapeXml(text), { rate: 1 });
          const chunks = [];
          await new Promise((resolve, reject) => { audioStream.on('data', c => chunks.push(c)); audioStream.on('end', resolve); audioStream.on('error', reject); });
          return Buffer.concat(chunks);
        })(),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Edge synthesis deadline')), 45000); }),
      ]);
      assert(audio.length > 3000, 'Edge returned empty/truncated audio');
      fs.writeFileSync(file, audio);
      assert(duration(file) > 1, 'Invalid Edge MP3');
      write(stamp, { provider: 'EDGE_READ_ALOUD', voice, text_hash: textHash, text, bytes: audio.length, duration_seconds: duration(file) });
      return;
    } catch (error) {
      if (attempt === 2) throw error;
      console.log('Retry Edge: ' + path.basename(file));
    } finally { clearTimeout(timer); tts.close(); }
  }
}
async function audioAssets() {
  for (const exercise of content) {
    const folder = path.join(out, exercise.slug);
    fs.mkdirSync(folder, { recursive: true });
    const readyFile = path.join(folder, 'audio-manifest.json');
    if (fs.existsSync(readyFile)) {
      const ready = read(readyFile);
      const current = ready.voice === voice && ready.target_seconds === exercise.target_seconds && ready.segments.length === exercise.segments.length && ready.segments.every((s,i) => s.text === exercise.segments[i][0] && s.text_vi === exercise.segments[i][1]);
      if (current && fs.existsSync(ready.full) && sha(fs.readFileSync(ready.full)) === ready.full_sha256 && ready.segments.every(s => fs.existsSync(s.file) && sha(fs.readFileSync(s.file)) === s.sha256)) {
        console.log('Reuse verified local audio: ' + exercise.slug);
        continue;
      }
    }
    await pool(exercise.segments, async ([text], i) => {
      await synthesize(text, path.join(folder, `raw-${String(i).padStart(2, '0')}.mp3`));
      console.log(`${exercise.slug}: voice ${i + 1}/${exercise.segments.length}`);
    });
    const rawDuration = exercise.segments.reduce((sum, _, i) => sum + duration(path.join(folder, `raw-${String(i).padStart(2, '0')}.mp3`)), 0);
    // Include a short breathing pause, then make a modest tempo adjustment toward the requested length.
    const tempo = rawDuration / (exercise.target_seconds - exercise.segments.length * 0.15);
    assert(tempo >= 0.75 && tempo <= 1.3, `${exercise.slug}: unnatural tempo ${tempo}`);
    let position = 0;
    const clips = exercise.segments.map(([text, text_vi], i) => {
      const prefix = path.join(folder, `segment-${String(i).padStart(2, '0')}`);
      runFF(['-i', path.join(folder, `raw-${String(i).padStart(2, '0')}.mp3`), '-af', `atempo=${tempo.toFixed(8)},apad=pad_dur=0.15`, '-ar', '24000', '-ac', '1', '-c:a', 'pcm_s16le', prefix + '.wav']);
      runFF(['-i', prefix + '.wav', '-c:a', 'libmp3lame', '-b:a', '64k', '-ar', '24000', prefix + '.mp3']);
      const seconds = duration(prefix + '.wav');
      const start = position; position += seconds;
      return { index: i, text, text_vi, file: prefix + '.mp3', wav: prefix + '.wav', start, end: position, audio_duration: duration(prefix + '.mp3'), sha256: sha(fs.readFileSync(prefix + '.mp3')) };
    });
    const list = path.join(folder, 'concat.txt');
    fs.writeFileSync(list, clips.map(c => `file '${c.wav.replace(/\\/g, '/')}'`).join('\n'));
    const full = path.join(folder, 'full.mp3');
    runFF(['-f', 'concat', '-safe', '0', '-i', list, '-c:a', 'libmp3lame', '-b:a', '64k', '-ar', '24000', full]);
    // Decode and count actual samples as an independent check that every segment is present.
    const pcm = execFileSync(ffmpeg, ['-nostdin', '-v', 'error', '-i', full, '-f', 's16le', '-ar', '24000', '-ac', '1', 'pipe:1'], { windowsHide: true, maxBuffer: 25 * 1024 * 1024 });
    const actual = duration(full);
    assert(Math.abs(pcm.length / 48000 - position) < 0.1, 'Full audio does not contain all segment samples');
    assert(Math.abs(actual - exercise.target_seconds) < Math.max(2, exercise.target_seconds * 0.025), 'Duration outside target range');
    clips[clips.length - 1].end = actual;
    const assets = { slug: exercise.slug, provider: 'EDGE_READ_ALOUD', voice, target_seconds: exercise.target_seconds, duration_seconds: actual, decoded_duration_seconds: pcm.length / 48000, tempo, full, full_sha256: sha(fs.readFileSync(full)), segments: clips };
    write(path.join(folder, 'audio-manifest.json'), assets);
    console.log(JSON.stringify({ prepared: exercise.slug, seconds: actual, segments: clips.length, tempo }));
  }
}
function preview(text, blanks, ratio) {
  const hidden = [...blanks].sort((a,b) => b.difficulty_weight-a.difficulty_weight || a.blank_index-b.blank_index).slice(0, Math.ceil(blanks.length * ratio)).map(b => b.blank_index);
  let result = text;
  for (const blank of [...blanks].sort((a,b) => b.start_char-a.start_char)) if (hidden.includes(blank.blank_index)) result = result.slice(0,blank.start_char)+'[____]'+result.slice(blank.end_char);
  return { blanks_to_hide: hidden, show_first_letter: false, show_length: false, preview_text: result, preview_text_with_hints: result };
}
async function connect() {
  assert(env.MONGODB_URI_PRACTICE || env.MONGODB_PRACTICE_URI, 'Missing configured practice DB URI');
  const practice = await mongoose.createConnection(env.MONGODB_URI_PRACTICE || env.MONGODB_PRACTICE_URI, { serverSelectionTimeoutMS: 15000 }).asPromise();
  try {
    const media = await mongoose.createConnection(env.MONGODB_URI_MEDIA || env.MONGODB_MEDIA_URI, { serverSelectionTimeoutMS: 15000 }).asPromise();
    try {
      const vocabulary = await mongoose.createConnection(env.MONGODB_URI_VOCABULARY, { serverSelectionTimeoutMS: 15000 }).asPromise();
      return { practice, media, vocabulary };
    } catch (e) { await media.close(); throw e; }
  } catch (e) { await practice.close(); throw e; }
}
async function documents(connections) {
  const { practice, vocabulary } = connections;
  const words = [...new Set(content.flatMap(e => e.segments.flatMap(([text]) => wordMatches(text).map(m => m[0].toLowerCase()))))];
  const vocab = await vocabulary.db.collection('vocabularies').find({ wl: { $in: words }, isDeleted: { $ne: true } }, { projection: { w:1, wl:1 } }).sort({ _id:1 }).toArray();
  const byWord = new Map();
  for (const row of vocab) if (!byWord.has(row.wl) && row.w.toLowerCase() === row.wl) byWord.set(row.wl, String(row._id));
  const prepared = [], allMedia = [], assets = [], now = new Date();
  for (const exercise of content) {
    const context = await practice.db.collection('practice_contexts').findOne({ code:exercise.context_code, status:'ACTIVE', isDeleted:{$ne:true} });
    assert(context, 'Missing live topic ' + exercise.context_code);
    const grammar = await practice.db.collection('grammar_knowledge').find({ code:{$in:exercise.grammar_codes}, status:'ACTIVE', isDeleted:{$ne:true} }).toArray();
    assert(grammar.length === exercise.grammar_codes.length, 'Missing live grammar');
    const manifest = read(path.join(out, exercise.slug, 'audio-manifest.json'));
    assert(manifest.segments.every((s,i) => s.text === exercise.segments[i][0]), 'Stale audio transcript');
    const idFile = path.join(out, exercise.slug, 'ids.json');
    const ids = fs.existsSync(idFile) ? read(idFile) : { source:String(new mongoose.Types.ObjectId()), item:String(new mongoose.Types.ObjectId()), media:Array.from({length:manifest.segments.length+1},()=>String(new mongoose.Types.ObjectId())), segments:manifest.segments.map(()=>String(new mongoose.Types.ObjectId())) };
    write(idFile, ids);
    const mediaFor = (file, hash, seconds, index, text) => {
      const key = `practice/listening/dictation/${exercise.slug}/${hash.slice(0,24)}.mp3`;
      const bytes = fs.readFileSync(file);
      assert(sha(bytes) === hash, 'Asset checksum mismatch');
      const media = { _id:new mongoose.Types.ObjectId(ids.media[index]), filename:path.basename(file), storage_key:key, file_path:key, mime_type:'audio/mpeg', file_size_bytes:bytes.length, duration_seconds:seconds, media_owner_type:'SYSTEM', content_type:'AUDIO', status:'CONFIRMED', source:batch, tts_provider:'EDGE_READ_ALOUD', tts_voice:voice, tts_text_hash:sha(Buffer.from(text)), audio_sha256:hash, alt_text_en:text.slice(0,200), is_active:true, is_marked_for_deletion:false, isDeleted:false, created_at:now, updated_at:now };
      allMedia.push(media); assets.push({file,key,sha256:hash,bytes:bytes.length});
      return media;
    };
    const fullMedia = mediaFor(manifest.full,manifest.full_sha256,manifest.duration_seconds,0,exercise.segments.map(s=>s[0]).join('\n'));
    const difficulty = Object.fromEntries([['easy',0.2,90,5],['medium',0.5,120,4],['hard',1,180,3]].map(([name,ratio,time,replays])=>[name,{hide_ratio:ratio,blank_types:['WORD'],show_first_letter:false,show_length:false,time_per_segment:time,allow_replay:true,replay_limit:replays}]));
    let globalIndex = 0;
    const targetIds = new Set();
    const segments = manifest.segments.map((clip,i) => {
      const clipMedia = mediaFor(clip.file,clip.sha256,clip.audio_duration,i+1,clip.text);
      const matches = wordMatches(clip.text);
      const blanks = matches.map((match,bi)=> {
        const word=match[0], lower=word.toLowerCase(), lexical=byWord.get(lower);
        if (lexical) targetIds.add(lexical);
        const blank={blank_index:bi,global_index:globalIndex++,blank_type:'WORD',correct_answer:word,alternative_answers:[],start_char:match.index,end_char:match.index+word.length,start_word:bi,end_word:bi,is_key_word:word.length>=5,difficulty_weight:word.length>=5?3:word.length>=3?2:1};
        if (lexical) blank.lexical_item_id=lexical;
        const modal = grammar.find(g=>g.code==='MODALS_ADVICE_OBLIGATION');
        if (modal && ['must','should'].includes(lower)) blank.grammar_knowledge_id=String(modal._id);
        return blank;
      });
      const previews=Object.fromEntries(Object.entries(difficulty).map(([name,cfg])=>[name,preview(clip.text,blanks,cfg.hide_ratio)]));
      return {_id:new mongoose.Types.ObjectId(ids.segments[i]),dictation_id:new mongoose.Types.ObjectId(ids.source),segment_index:i,start_time:clip.start,end_time:clip.end,duration_seconds:clip.end-clip.start,text:clip.text,text_vi:clip.text_vi,word_count:matches.length,blanks,total_blanks:blanks.length,difficulty_preview:previews,audio_segment_url:clipMedia.storage_key,audio_segment_media_id:String(clipMedia._id),status:'PUBLISHED',isDeleted:false,created_at:now,updated_at:now};
    });
    const grammarIds=grammar.map(g=>String(g._id));
    const source={_id:new mongoose.Types.ObjectId(ids.source),revision:1,title:exercise.title,title_vi:exercise.title_vi,description:'An original, realistic training scenario. Listen and complete the missing words.',description_vi:'Kịch bản luyện tập mô phỏng tình huống thực tế. Nghe và điền các từ còn thiếu.',domain:'LISTENING',exercise_type:'DICTATION',audio_media_id:String(fullMedia._id),audio_url:fullMedia.storage_key,duration_seconds:manifest.duration_seconds,transcript:exercise.segments.map(s=>s[0]).join('\n'),transcript_vi:exercise.segments.map(s=>s[1]).join('\n'),total_segments:segments.length,total_words:globalIndex,difficulty_settings:difficulty,settings:{show_transcript_after:true,show_answers_immediately:true,enable_hints:true,max_hints_per_segment:3,playback_speeds:[0.5,0.75,1,1.25,1.5],default_playback_speed:1},context_id:String(context._id),context_path:context.path,cefr_level:exercise.cefr_level,difficulty_level:exercise.difficulty_level,target_lexical_item_ids:[...targetIds],target_grammar_knowledge_ids:grammarIds,total_attempts:0,avg_score:0,avg_completion_time_seconds:0,status:'PUBLISHED',isDeleted:false,source:batch,authorship:{scenario_type:'ORIGINAL_REALISTIC_SIMULATION',context_code:context.code,tts_provider:'EDGE_READ_ALOUD',tts_voice:voice,target_duration_seconds:exercise.target_seconds},created_at:now,updated_at:now};
    const item={_id:new mongoose.Types.ObjectId(ids.item),revision:1,title:source.title,title_vi:source.title_vi,domain:'LISTENING',question_type:'FILL_BLANK',exercise_type:'DICTATION',question_text_en:source.description,question_text_vi:source.description_vi,instruction_en:'Listen to each segment and fill in the missing words.',instruction_vi:'Nghe từng đoạn và điền các từ còn thiếu.',listening_exercise_id:String(source._id),context_id:String(context._id),context_path:context.path,difficulty_level:source.difficulty_level,cefr_level:source.cefr_level,target_grammar_knowledge_ids:grammarIds,target_lexical_item_ids:[...targetIds],status:'PUBLISHED',isDeleted:false,source:batch,created_at:now,updated_at:now};
    assert(targetIds.size>5, 'Too few real vocabulary connections');
    assert(segments.map(s=>s.text).join('\n')===source.transcript,'Transcript mismatch');
    for(const segment of segments){assert(segment.end_time>segment.start_time,'Invalid timeline');for(const blank of segment.blanks)assert(segment.text.slice(blank.start_char,blank.end_char)===blank.correct_answer,'Blank offset mismatch');}
    prepared.push({source,segments,item});
  }
  return {prepared,allMedia,assets};
}
async function validateSchemas(pack) {
  // Validate against the same Mongoose schemas used by the running service, without writing or bootstrapping Nest.
  process.env.TS_NODE_TRANSPILE_ONLY='true';
  require('ts-node').register({transpileOnly:true,project:path.join(root,'tsconfig.json')});
  require('tsconfig-paths/register');
  const Source=mongoose.model('AuthoredPackSource',require('../apps/practice-service/src/modules/core/schemas/dictation.schema').ListeningDictationSchema);
  const Segment=mongoose.model('AuthoredPackSegment',require('../apps/practice-service/src/modules/core/schemas/dictation-segment.schema').DictationSegmentSchema);
  const Item=mongoose.model('AuthoredPackItem',require('../apps/practice-service/src/modules/core/schemas/practice-item.schema').PracticeItemSchema);
  const Media=mongoose.model('AuthoredPackMedia',require('../apps/media-service/src/schemas/media-file.schema').MediaFileSchema);
  for(const entry of pack.prepared){await new Source(entry.source).validate();for(const segment of entry.segments)await new Segment(segment).validate();await new Item(entry.item).validate();}
  for(const media of pack.allMedia)await new Media(media).validate();
}
async function verifyPersisted(connections,s3,pack){
  const {practice,media}=connections;
  const summary=[];
  for(const entry of pack.prepared){
    const source=await practice.db.collection('listening_dictations').findOne({_id:entry.source._id,status:'PUBLISHED',isDeleted:{$ne:true}});
    assert(source && source.transcript===entry.source.transcript,'Stored source missing or changed');
    const segments=await practice.db.collection('dictation_segments').find({dictation_id:source._id,status:'PUBLISHED',isDeleted:{$ne:true}}).sort({segment_index:1}).toArray();
    assert(segments.length===source.total_segments,'Stored segment count mismatch');
    assert(segments.map(s=>s.text).join('\n')===source.transcript,'Stored full transcript mismatch');
    assert(await practice.db.collection('practice_items').countDocuments({_id:entry.item._id,listening_exercise_id:String(source._id),status:'PUBLISHED'})===1,'Catalog reference missing');
    assert(await practice.db.collection('practice_contexts').countDocuments({_id:new mongoose.Types.ObjectId(source.context_id),status:'ACTIVE'})===1,'Context link broken');
    assert(await practice.db.collection('grammar_knowledge').countDocuments({_id:{$in:source.target_grammar_knowledge_ids.map(id=>new mongoose.Types.ObjectId(id))},status:'ACTIVE'})===source.target_grammar_knowledge_ids.length,'Grammar link broken');
    // Vocabulary._id is a string in this service; practice taxonomy uses BSON ObjectId.
    assert(await connections.vocabulary.db.collection('vocabularies').countDocuments({_id:{$in:source.target_lexical_item_ids},isDeleted:{$ne:true}})===source.target_lexical_item_ids.length,'Vocabulary link broken');
    for(const seg of segments)for(const blank of seg.blanks)assert(seg.text.slice(blank.start_char,blank.end_char)===blank.correct_answer,'Stored blank offset mismatch');
    summary.push({id:String(source._id),title:source.title_vi,seconds:source.duration_seconds,segments:segments.length,words:source.total_words,context:source.context_path,grammar_links:source.target_grammar_knowledge_ids.length,vocabulary_links:source.target_lexical_item_ids.length});
  }
  assert(await media.db.collection('media_files').countDocuments({_id:{$in:pack.allMedia.map(m=>m._id)},status:'CONFIRMED'})===pack.allMedia.length,'Media records missing');
  await pool(pack.assets,async asset=>{const r=await s3.send(new GetObjectCommand({Bucket:env.R2_BUCKET_NAME,Key:asset.key}),{abortSignal:AbortSignal.timeout(20000)});const bytes=Buffer.from(await r.Body.transformToByteArray());assert(sha(bytes)===asset.sha256,'R2 readback checksum mismatch '+asset.key);});
  write(path.join(out,'published-verification.json'),{verified_at:new Date(),provider:'EDGE_READ_ALOUD',paid_azure_calls:0,media_files:pack.assets.length,r2_readback_checksums_verified:pack.assets.length,exercises:summary});
  console.log(JSON.stringify({verified:true,media:pack.assets.length,exercises:summary},null,2));
}
async function main(){
  fs.mkdirSync(out,{recursive:true});
  if(!process.argv.includes('--verify'))await audioAssets();
  const connections=await connect();
  const s3=new S3Client({region:'auto',endpoint:`https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,credentials:{accessKeyId:env.R2_ACCESS_KEY_ID,secretAccessKey:env.R2_SECRET_ACCESS_KEY},maxAttempts:2});
  try{
    const pack=await documents(connections);
    await validateSchemas(pack);
    fs.writeFileSync(path.join(out,'prepared-documents.ejson'),EJSON.stringify(pack,null,2,{relaxed:false}));
    if(process.argv.includes('--verify'))return await verifyPersisted(connections,s3,pack);
    console.log('Validated against production schemas: '+pack.prepared.length+' exercises, '+pack.allMedia.length+' media assets.');
    if(!process.argv.includes('--publish'))return;
    // Valid, checksum-verified objects must exist before any practice item becomes visible.
    await pool(pack.assets,async asset=>{
      const document = pack.allMedia.find(m => m.storage_key === asset.key);
      assert(document, 'Prepared media reference missing');
      const registered = await storeMedia({ folder: asset.key.slice(0, asset.key.lastIndexOf('/')), filename: asset.key.split('/').pop(),
        storage_key: asset.key, media_id: String(document._id), mime_type: 'audio/mpeg', buffer: fs.readFileSync(asset.file),
        duration_seconds: document.duration_seconds, metadata: document });
      assert(registered.media_id === String(document._id), 'Media registration ID mismatch');
      const remote=await s3.send(new GetObjectCommand({Bucket:env.R2_BUCKET_NAME,Key:asset.key}),{abortSignal:AbortSignal.timeout(20000)});
      assert(sha(Buffer.from(await remote.Body.transformToByteArray()))===asset.sha256,'R2 upload checksum mismatch');
    });
    const practiceSession=await connections.practice.startSession();
    try{await practiceSession.withTransaction(async()=>{for(const entry of pack.prepared){
      const old=await connections.practice.db.collection('listening_dictations').findOne({_id:entry.source._id},{session:practiceSession});
      if(old){assert(old.source===batch&&old.transcript===entry.source.transcript,'Existing exercise conflict');continue;}
      assert(await connections.practice.db.collection('listening_dictations').countDocuments({title:entry.source.title,isDeleted:{$ne:true}},{session:practiceSession})===0,'Duplicate title');
      await connections.practice.db.collection('listening_dictations').insertOne(entry.source,{session:practiceSession});
      await connections.practice.db.collection('dictation_segments').insertMany(entry.segments,{session:practiceSession});
      await connections.practice.db.collection('practice_items').insertOne(entry.item,{session:practiceSession});
    }});}finally{await practiceSession.endSession();}
    await verifyPersisted(connections,s3,pack);
  }finally{s3.destroy();await Promise.all(Object.values(connections).map(c=>c.close()));}
}
main().catch(error=>{console.error(error.stack?.replace(/mongodb(?:\+srv)?:\/\/[^\s]+/g,'[redacted]')||error.name);process.exitCode=1;});
