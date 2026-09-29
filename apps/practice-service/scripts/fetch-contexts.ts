import * as dotenv from 'dotenv';
import path from 'path';
const envPath = path.join(__dirname, '..', '..', '..', '.env');
dotenv.config({ path: envPath });

import { fixDnsForAtlas } from '../../../libs/common/src/utils/dns-fix';
fixDnsForAtlas();

import { MongoClient } from 'mongodb';

async function main() {
  const client = new MongoClient(process.env.MONGODB_URI_PRACTICE || 'mongodb://nguyentannghi5722_db_user:dVTaA63t2DzGFnE4@cluster0.cdxxx1g.mongodb.net/practice_db?appName=Cluster0');
  await client.connect();
  const db = client.db();
  const contexts = await db.collection('practice_contexts').find({ is_selectable: true }).limit(50).toArray();
  console.log('--- FOUND SELECTABLE CONTEXTS ---');
  contexts.forEach(c => {
    console.log(`CODE: "${c.code}" | ID: "${c._id}" | NAME_VI: "${c.name_vi || c.name_en}"`);
  });
  await client.close();
}

main();
