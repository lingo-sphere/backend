/**
 * @file vocabulary-topics.seed.ts
 * @description Seed data cho topics vocabulary
 */

import mongoose from 'mongoose';

interface TopicSeed {
  name_en: string;
  name_vi: string;
  slug: string;
  description_en?: string;
  description_vi?: string;
  cefr_level?: string;
  is_featured?: boolean;
  display_order: number;
}

export const TOPICS_SEED_DATA: TopicSeed[] = [
  // Communication & Daily Life
  {
    name_en: 'Daily Communication',
    name_vi: 'Giao Tiếp Hàng Ngày',
    slug: 'daily-communication',
    description_en: 'Common words and phrases for everyday conversations',
    description_vi: 'Từ vựng và cụm từ phổ biến cho giao tiếp hàng ngày',
    cefr_level: 'A1',
    is_featured: true,
    display_order: 1,
  },
  {
    name_en: 'Family & Relationships',
    name_vi: 'Gia Đình & Quan Hệ',
    slug: 'family-relationships',
    description_en: 'Words related to family members and relationships',
    description_vi: 'Từ vựng liên quan đến thành viên gia đình và quan hệ',
    cefr_level: 'A1',
    is_featured: true,
    display_order: 2,
  },

  // Travel & Transportation
  {
    name_en: 'Travel & Tourism',
    name_vi: 'Du Lịch & Du Lịch',
    slug: 'travel-tourism',
    description_en: 'Essential vocabulary for traveling and tourism',
    description_vi: 'Từ vựng thiết yếu cho du lịch và du lịch',
    cefr_level: 'A2',
    is_featured: true,
    display_order: 3,
  },
  {
    name_en: 'Transportation',
    name_vi: 'Giao Thông',
    slug: 'transportation',
    description_en: 'Words for vehicles, directions and getting around',
    description_vi: 'Từ vựng về phương tiện, chỉ đường và di chuyển',
    cefr_level: 'A1',
    is_featured: false,
    display_order: 4,
  },

  // Food & Dining
  {
    name_en: 'Food & Restaurants',
    name_vi: 'Đồ Ăn & Nhà Hàng',
    slug: 'food-restaurants',
    description_en: 'Vocabulary for food, cooking and dining out',
    description_vi: 'Từ vựng về đồ ăn, nấu ăn và ăn ngoài',
    cefr_level: 'A1',
    is_featured: true,
    display_order: 5,
  },

  // Health & Body
  {
    name_en: 'Health & Medical',
    name_vi: 'Sức Khỏe & Y Tế',
    slug: 'health-medical',
    description_en: 'Medical and health-related vocabulary',
    description_vi: 'Từ vựng y khoa và liên quan đến sức khỏe',
    cefr_level: 'B1',
    is_featured: true,
    display_order: 6,
  },
  {
    name_en: 'Body & Appearance',
    name_vi: 'Cơ Thể & Ngoại Hình',
    slug: 'body-appearance',
    description_en: 'Words describing body parts and physical appearance',
    description_vi: 'Từ vựng mô tả bộ phận cơ thể và ngoại hình',
    cefr_level: 'A1',
    is_featured: false,
    display_order: 7,
  },

  // Work & Business
  {
    name_en: 'Business & Office',
    name_vi: 'Kinh Doanh & Văn Phòng',
    slug: 'business-office',
    description_en: 'Professional and business vocabulary',
    description_vi: 'Từ vựng chuyên nghiệp và kinh doanh',
    cefr_level: 'B1',
    is_featured: true,
    display_order: 8,
  },
  {
    name_en: 'Jobs & Professions',
    name_vi: 'Nghề Nghiệp',
    slug: 'jobs-professions',
    description_en: 'Occupations and work-related terms',
    description_vi: 'Nghề nghiệp và thuật ngữ liên quan đến công việc',
    cefr_level: 'A2',
    is_featured: false,
    display_order: 9,
  },
  {
    name_en: 'Business Finance',
    name_vi: 'Tài Chính Kinh Doanh',
    slug: 'business-finance',
    description_en: 'Financial and banking vocabulary',
    description_vi: 'Từ vựng tài chính và ngân hàng',
    cefr_level: 'B2',
    is_featured: false,
    display_order: 10,
  },
  {
    name_en: 'Contract Terms',
    name_vi: 'Điều Khoản Hợp Đồng',
    slug: 'contract-terms',
    description_en: 'Legal and contract terminology',
    description_vi: 'Thuật ngữ pháp lý và hợp đồng',
    cefr_level: 'C1',
    is_featured: false,
    display_order: 11,
  },

  // Technology
  {
    name_en: 'Technology & Computers',
    name_vi: 'Công Nghệ & Máy Tính',
    slug: 'technology-computers',
    description_en: 'IT and digital technology vocabulary',
    description_vi: 'Từ vựng CNTT và công nghệ số',
    cefr_level: 'B1',
    is_featured: true,
    display_order: 12,
  },
  {
    name_en: 'Internet & Social Media',
    name_vi: 'Internet & Mạng Xã Hội',
    slug: 'internet-social-media',
    description_en: 'Online and social media terminology',
    description_vi: 'Thuật ngữ trực tuyến và mạng xã hội',
    cefr_level: 'A2',
    is_featured: false,
    display_order: 13,
  },

  // Education
  {
    name_en: 'Education & School',
    name_vi: 'Giáo Dục & Trường Học',
    slug: 'education-school',
    description_en: 'Academic and educational vocabulary',
    description_vi: 'Từ vựng học thuật và giáo dục',
    cefr_level: 'A2',
    is_featured: false,
    display_order: 14,
  },

  // Nature & Environment
  {
    name_en: 'Nature & Environment',
    name_vi: 'Thiên Nhiên & Môi Trường',
    slug: 'nature-environment',
    description_en: 'Nature, weather and environmental terms',
    description_vi: 'Thiên nhiên, thời tiết và thuật ngữ môi trường',
    cefr_level: 'A2',
    is_featured: false,
    display_order: 15,
  },
  {
    name_en: 'Animals & Pets',
    name_vi: 'Động Vật & Thú Cưng',
    slug: 'animals-pets',
    description_en: 'Animal names and related vocabulary',
    description_vi: 'Tên động vật và từ vựng liên quan',
    cefr_level: 'A1',
    is_featured: false,
    display_order: 16,
  },

  // Sports & Entertainment
  {
    name_en: 'Sports & Fitness',
    name_vi: 'Thể Thao & Thể Hình',
    slug: 'sports-fitness',
    description_en: 'Sports activities and fitness vocabulary',
    description_vi: 'Hoạt động thể thao và từ vựng thể hình',
    cefr_level: 'A2',
    is_featured: false,
    display_order: 17,
  },
  {
    name_en: 'Music & Arts',
    name_vi: 'Âm Nhạc & Nghệ Thuật',
    slug: 'music-arts',
    description_en: 'Musical and artistic vocabulary',
    description_vi: 'Từ vựng âm nhạc và nghệ thuật',
    cefr_level: 'A2',
    is_featured: false,
    display_order: 18,
  },
  {
    name_en: 'Movies & Entertainment',
    name_vi: 'Phim Ảnh & Giải Trí',
    slug: 'movies-entertainment',
    description_en: 'Cinema and entertainment vocabulary',
    description_vi: 'Từ vựng điện ảnh và giải trí',
    cefr_level: 'A2',
    is_featured: false,
    display_order: 19,
  },

  // Shopping & Money
  {
    name_en: 'Shopping & Retail',
    name_vi: 'Mua Sắm & Bán Lẻ',
    slug: 'shopping-retail',
    description_en: 'Shopping and retail vocabulary',
    description_vi: 'Từ vựng mua sắm và bán lẻ',
    cefr_level: 'A1',
    is_featured: false,
    display_order: 20,
  },
  {
    name_en: 'Money & Banking',
    name_vi: 'Tiền Tệ & Ngân Hàng',
    slug: 'money-banking',
    description_en: 'Financial and banking terms',
    description_vi: 'Thuật ngữ tài chính và ngân hàng',
    cefr_level: 'B1',
    is_featured: false,
    display_order: 21,
  },

  // Housing & Living
  {
    name_en: 'Housing & Real Estate',
    name_vi: 'Nhà Ở & Bất Động Sản',
    slug: 'housing-real-estate',
    description_en: 'Home, housing and real estate vocabulary',
    description_vi: 'Từ vựng về nhà ở và bất động sản',
    cefr_level: 'B1',
    is_featured: false,
    display_order: 22,
  },
  {
    name_en: 'Household Items',
    name_vi: 'Đồ Gia Dụng',
    slug: 'household-items',
    description_en: 'Home appliances and furniture',
    description_vi: 'Đồ gia dụng và nội thất',
    cefr_level: 'A1',
    is_featured: false,
    display_order: 23,
  },

  // Social Issues
  {
    name_en: 'Social Issues',
    name_vi: 'Vấn Đề Xã Hội',
    slug: 'social-issues',
    description_en: 'Society and social topics vocabulary',
    description_vi: 'Từ vựng về xã hội và các vấn đề xã hội',
    cefr_level: 'B2',
    is_featured: false,
    display_order: 24,
  },
  {
    name_en: 'Politics & Government',
    name_vi: 'Chính Trị & Chính Phủ',
    slug: 'politics-government',
    description_en: 'Political and governmental vocabulary',
    description_vi: 'Từ vựng chính trị và chính phủ',
    cefr_level: 'C1',
    is_featured: false,
    display_order: 25,
  },

  // Science & Nature
  {
    name_en: 'Science & Research',
    name_vi: 'Khoa Học & Nghiên Cứu',
    slug: 'science-research',
    description_en: 'Scientific and research terminology',
    description_vi: 'Thuật ngữ khoa học và nghiên cứu',
    cefr_level: 'B2',
    is_featured: false,
    display_order: 26,
  },
  {
    name_en: 'Space & Astronomy',
    name_vi: 'Vũ Trụ & Thiên Văn',
    slug: 'space-astronomy',
    description_en: 'Space and astronomy vocabulary',
    description_vi: 'Từ vựng về vũ trụ và thiên văn học',
    cefr_level: 'B2',
    is_featured: false,
    display_order: 27,
  },

  // Communication Skills
  {
    name_en: 'Communication Skills',
    name_vi: 'Kỹ Năng Giao Tiếp',
    slug: 'communication-skills',
    description_en: 'Expressions for effective communication',
    description_vi: 'Cụm từ giao tiếp hiệu quả',
    cefr_level: 'A2',
    is_featured: true,
    display_order: 28,
  },
  {
    name_en: 'Email & Letter Writing',
    name_vi: 'Email & Viết Thư',
    slug: 'email-letter-writing',
    description_en: 'Business correspondence vocabulary',
    description_vi: 'Từ vựng giao tiếp kinh doanh',
    cefr_level: 'B1',
    is_featured: false,
    display_order: 29,
  },

  // TOEIC/Exams
  {
    name_en: 'TOEIC Part 5',
    name_vi: 'TOEIC Phần 5',
    slug: 'toeic-part-5',
    description_en: 'Vocabulary for TOEIC Part 5 (Incomplete Sentences)',
    description_vi: 'Từ vựng cho TOEIC Phần 5 (Hoàn thành câu)',
    cefr_level: 'B1',
    is_featured: true,
    display_order: 30,
  },
  {
    name_en: 'TOEIC Part 6',
    name_vi: 'TOEIC Phần 6',
    slug: 'toeic-part-6',
    description_en: 'Vocabulary for TOEIC Part 6 (Cloze Test)',
    description_vi: 'Từ vựng cho TOEIC Phần 6 (Điền vào chỗ trống)',
    cefr_level: 'B1',
    is_featured: false,
    display_order: 31,
  },
  {
    name_en: 'TOEIC Part 7',
    name_vi: 'TOEIC Phần 7',
    slug: 'toeic-part-7',
    description_en: 'Vocabulary for TOEIC Part 7 (Reading Comprehension)',
    description_vi: 'Từ vựng cho TOEIC Phần 7 (Đọc hiểu)',
    cefr_level: 'B2',
    is_featured: false,
    display_order: 32,
  },
];

export async function seedVocabularyTopics(
  vocabUri: string,
  logger: { log: (msg: string) => void },
): Promise<void> {
  const conn = await mongoose.createConnection(vocabUri).asPromise();
  const topicsCollection = conn.collection('topics');

  logger.log('🔄 [VocabularyTopicsSeed] Seeding topics...');

  for (const topicData of TOPICS_SEED_DATA) {
    try {
      const existing = await topicsCollection.findOne({ slug: topicData.slug });

      if (existing) {
        // Update existing topic
        await topicsCollection.updateOne(
          { _id: existing._id },
          {
            $set: {
              name_en: topicData.name_en,
              name_vi: topicData.name_vi,
              description_en: topicData.description_en,
              description_vi: topicData.description_vi,
              cefr_level: topicData.cefr_level,
              is_featured: topicData.is_featured,
              display_order: topicData.display_order,
              status: 'ACTIVE',
              isDeleted: false,
            },
          },
        );
        logger.log(`[VocabularyTopicsSeed] Updated: ${topicData.name_en}`);
      } else {
        // Create new topic
        await topicsCollection.insertOne({
          ...topicData,
          status: 'ACTIVE',
          lexical_count: 0,
          isDeleted: false,
          created_at: new Date(),
        });
        logger.log(`[VocabularyTopicsSeed] Created: ${topicData.name_en}`);
      }
    } catch (error) {
      logger.log(`[VocabularyTopicsSeed] Error seeding ${topicData.name_en}: ${error}`);
    }
  }

  await conn.close();
  logger.log('✅ [VocabularyTopicsSeed] Seed completed!');
}
