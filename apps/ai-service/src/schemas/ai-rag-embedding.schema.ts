import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type QdrantCollectionDocument = QdrantCollection & Document;
export type QdrantSyncStatusDocument = QdrantSyncStatus & Document;
export type VocabularyEmbeddingDocument = VocabularyEmbedding & Document;
export type GrammarEmbeddingDocument = GrammarEmbedding & Document;
export type ToeicEmbeddingDocument = ToeicEmbedding & Document;
export type AiContextCorpusDocument = AiContextCorpus & Document;
export type AiTrainingBatchDocument = AiTrainingBatch & Document;

// 1. Qdrant Collections Metadata
@Schema({
  collection: 'qdrant_collections',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class QdrantCollection {
  @Prop({ required: true, unique: true })
  collection_name: string;

  @Prop({ required: false })
  description: string;

  @Prop({ required: true, default: 384 })
  vector_size: number;

  @Prop({ required: true, default: 'COSINE' })
  distance_metric: string; // COSINE, EUCLIDEAN

  @Prop({ required: true, default: 'VOCABULARY' })
  purpose: string; // VOCABULARY, GRAMMAR, TOEIC, CONTEXT, CUSTOM

  @Prop({ type: Object, default: {} })
  payload_schema: Record<string, any>;

  @Prop({ required: true, default: 'READY' })
  status: string; // CREATING, READY, ERROR

  @Prop({ default: 0 })
  total_points: number;

  @Prop({ default: 0 })
  total_vectors_size_bytes: number;

  @Prop({ required: false })
  last_synced_at: Date;

  @Prop({ type: Object, default: {} })
  hnsw_params: Record<string, any>;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}
export const QdrantCollectionSchema = SchemaFactory.createForClass(QdrantCollection);
QdrantCollectionSchema.plugin(softDeletePlugin);

// 2. Qdrant Sync Status
@Schema({
  collection: 'qdrant_sync_statuses',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class QdrantSyncStatus {
  @Prop({ required: true, index: true })
  collection_name: string;

  @Prop({ required: true, default: 'INCREMENTAL' })
  sync_type: string; // INITIAL, INCREMENTAL, FULL

  @Prop({ required: true, default: 'COMPLETED', index: true })
  status: string; // PENDING, RUNNING, COMPLETED, FAILED

  @Prop({ default: 0 })
  total_records: number;

  @Prop({ default: 0 })
  processed_records: number;

  @Prop({ default: 0 })
  failed_records: number;

  @Prop({ required: false })
  started_at: Date;

  @Prop({ required: false })
  completed_at: Date;

  @Prop({ default: 0 })
  duration_seconds: number;

  @Prop({ required: false })
  last_synced_id: string;

  @Prop({ required: false })
  last_synced_at: Date;

  @Prop({ type: [Object], default: [] })
  error_samples: any[];

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}
export const QdrantSyncStatusSchema = SchemaFactory.createForClass(QdrantSyncStatus);
QdrantSyncStatusSchema.plugin(softDeletePlugin);
QdrantSyncStatusSchema.index({ collection_name: 1, status: 1 });

// 3. Vocabulary Embeddings
@Schema({
  collection: 'vocabulary_embeddings',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class VocabularyEmbedding {
  @Prop({ required: true, index: true })
  lexical_item_id: string; // Ref to Vocabulary Service

  @Prop({ required: true })
  embedding_vector_id: string;

  @Prop({ required: false })
  chunk_text: string;

  @Prop({ required: true, default: 0 })
  chunk_index: number;

  @Prop({ required: false })
  cefr_level: string;

  @Prop({ required: false })
  topic_id: string;

  @Prop({ required: false })
  source_type: string; // definition, example, ipa

  @Prop({ required: false, default: 'vocabulary_vectors' })
  qdrant_collection: string;

  @Prop({ required: false, index: true })
  qdrant_point_id: string;

  @Prop({ default: true })
  is_active: boolean;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}
export const VocabularyEmbeddingSchema = SchemaFactory.createForClass(VocabularyEmbedding);
VocabularyEmbeddingSchema.plugin(softDeletePlugin);
VocabularyEmbeddingSchema.index({ lexical_item_id: 1, chunk_index: 1 }, { unique: true });

// 4. Grammar Embeddings
@Schema({
  collection: 'grammar_embeddings',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class GrammarEmbedding {
  @Prop({ required: true, index: true })
  grammar_point_id: string;

  @Prop({ required: true })
  embedding_vector_id: string;

  @Prop({ required: false })
  chunk_text: string;

  @Prop({ required: true, default: 0 })
  chunk_index: number;

  @Prop({ required: false })
  cefr_level: string;

  @Prop({ required: false })
  topic_id: string;

  @Prop({ required: false })
  source_type: string; // rule, example, explanation

  @Prop({ required: false, default: 'grammar_vectors' })
  qdrant_collection: string;

  @Prop({ required: false, index: true })
  qdrant_point_id: string;

  @Prop({ default: true })
  is_active: boolean;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}
export const GrammarEmbeddingSchema = SchemaFactory.createForClass(GrammarEmbedding);
GrammarEmbeddingSchema.plugin(softDeletePlugin);
GrammarEmbeddingSchema.index({ grammar_point_id: 1, chunk_index: 1 }, { unique: true });

// 5. TOEIC Embeddings
@Schema({
  collection: 'toeic_embeddings',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class ToeicEmbedding {
  @Prop({ required: true, index: true })
  toeic_content_id: string;

  @Prop({ required: true, index: true })
  toeic_content_type: string; // QUESTION, PASSAGE, VOCABULARY, GRAMMAR

  @Prop({ required: true })
  embedding_vector_id: string;

  @Prop({ required: false })
  chunk_text: string;

  @Prop({ required: true, default: 0 })
  chunk_index: number;

  @Prop({ required: false, index: true })
  toeic_part: number; // 1-7

  @Prop({ required: false })
  cefr_level: string;

  @Prop({ required: false, default: 'toeic_vectors' })
  qdrant_collection: string;

  @Prop({ required: false, index: true })
  qdrant_point_id: string;

  @Prop({ default: true })
  is_active: boolean;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}
export const ToeicEmbeddingSchema = SchemaFactory.createForClass(ToeicEmbedding);
ToeicEmbeddingSchema.plugin(softDeletePlugin);
ToeicEmbeddingSchema.index({ toeic_content_id: 1, toeic_content_type: 1, toeic_part: 1 });

// 6. AI Context Corpus
@Schema({
  collection: 'ai_context_corpus',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class AiContextCorpus {
  @Prop({ required: true })
  title: string;

  @Prop({ required: false })
  description: string;

  @Prop({ required: true, index: true })
  source_type: string; // GRAMMAR, VOCABULARY, TOEIC, CUSTOM

  @Prop({ required: false })
  source_url: string;

  @Prop({ required: false })
  source_author: string;

  @Prop({ required: true, index: true })
  content_type: string; // RULE, EXAMPLE, EXPLANATION, PASSAGE

  @Prop({ required: true })
  content: string;

  @Prop({ required: true, default: 'en' })
  source_language: string;

  @Prop({ required: true, default: 'vi' })
  target_language: string;

  @Prop({ type: Object, default: {} })
  metadata: Record<string, any>;

  @Prop({ default: 1.0 })
  quality_score: number;

  @Prop({ default: false })
  is_verified: boolean;

  @Prop({ required: false })
  verification_status: string;

  @Prop({ required: false })
  vector_id: string;

  @Prop({ required: false })
  embedding_status: string;

  @Prop({ required: false })
  embedded_at: Date;

  @Prop({ default: true, index: true })
  is_active: boolean;

  @Prop({ default: false })
  is_featured: boolean;

  @Prop({ default: 0 })
  usage_count: number;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}
export const AiContextCorpusSchema = SchemaFactory.createForClass(AiContextCorpus);
AiContextCorpusSchema.plugin(softDeletePlugin);

// 7. AI Training Batches
@Schema({
  collection: 'ai_training_batches',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class AiTrainingBatch {
  @Prop({ required: true })
  name: string;

  @Prop({ required: false })
  description: string;

  @Prop({ required: true })
  created_by: string;

  @Prop({ required: true, default: 'ADMIN' })
  creator_type: string; // SYSTEM, ADMIN

  @Prop({ required: true })
  source_type: string;

  @Prop({ required: false })
  file_path: string;

  @Prop({ default: 0 })
  total_items: number;

  @Prop({ default: 0 })
  items_processed: number;

  @Prop({ default: 0 })
  items_success: number;

  @Prop({ default: 0 })
  items_failed: number;

  @Prop({ required: false })
  embedding_model_id: string;

  @Prop({ default: 512 })
  chunk_size: number;

  @Prop({ default: 50 })
  overlap: number;

  @Prop({ required: true, default: 'COMPLETED' })
  status: string; // PENDING, PROCESSING, COMPLETED, FAILED

  @Prop({ required: false })
  started_at: Date;

  @Prop({ required: false })
  completed_at: Date;

  @Prop({ default: 0 })
  duration_seconds: number;

  @Prop({ type: [Object], default: [] })
  error_samples: any[];

  @Prop({ required: false })
  qdrant_collection: string;

  @Prop({ default: 0 })
  qdrant_points_added: number;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}
export const AiTrainingBatchSchema = SchemaFactory.createForClass(AiTrainingBatch);
AiTrainingBatchSchema.plugin(softDeletePlugin);
