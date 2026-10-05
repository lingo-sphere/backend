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
  // 1. Daily Life & Foundations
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
    name_en: 'Time, Dates & Daily Routines',
    name_vi: 'Thời Gian & Thói Quen Hàng Ngày',
    slug: 'time-dates-daily-routines',
    description_en: 'Vocabulary for telling time, dates, calendar and daily routines',
    description_vi: 'Từ vựng về thời gian, ngày tháng, lịch trình và thói quen hàng ngày',
    cefr_level: 'A1',
    is_featured: false,
    display_order: 2,
  },
  {
    name_en: 'Family & Relationships',
    name_vi: 'Gia Đình & Quan Hệ',
    slug: 'family-relationships',
    description_en: 'Words related to family members and relationships',
    description_vi: 'Từ vựng liên quan đến thành viên gia đình và quan hệ',
    cefr_level: 'A1',
    is_featured: true,
    display_order: 3,
  },
  {
    name_en: 'Body & Appearance',
    name_vi: 'Cơ Thể & Ngoại Hình',
    slug: 'body-appearance',
    description_en: 'Words describing body parts and physical appearance',
    description_vi: 'Từ vựng mô tả bộ phận cơ thể và ngoại hình',
    cefr_level: 'A1',
    is_featured: false,
    display_order: 4,
  },
  {
    name_en: 'Emotions, Feelings & Personality',
    name_vi: 'Cảm Xúc & Tính Cách',
    slug: 'emotions-feelings-personality',
    description_en: 'Words describing human emotions, feelings and personality traits',
    description_vi: 'Từ vựng mô tả cảm xúc, tâm trạng và đặc điểm tính cách',
    cefr_level: 'A2',
    is_featured: true,
    display_order: 5,
  },
  {
    name_en: 'Clothes, Fashion & Accessories',
    name_vi: 'Trang Phục & Thời Trang',
    slug: 'clothes-fashion-accessories',
    description_en: 'Vocabulary for clothing, footwear, fashion styles and accessories',
    description_vi: 'Từ vựng về quần áo, trang phục, phong cách thời trang và phụ kiện',
    cefr_level: 'A1',
    is_featured: false,
    display_order: 6,
  },
  {
    name_en: 'Food & Restaurants',
    name_vi: 'Đồ Ăn & Nhà Hàng',
    slug: 'food-restaurants',
    description_en: 'Vocabulary for food, cooking and dining out',
    description_vi: 'Từ vựng về đồ ăn, nấu ăn và ăn ngoài',
    cefr_level: 'A1',
    is_featured: true,
    display_order: 7,
  },
  {
    name_en: 'Shopping & Retail',
    name_vi: 'Mua Sắm & Bán Lẻ',
    slug: 'shopping-retail',
    description_en: 'Shopping and retail vocabulary',
    description_vi: 'Từ vựng mua sắm và bán lẻ',
    cefr_level: 'A1',
    is_featured: false,
    display_order: 8,
  },
  {
    name_en: 'Household Items',
    name_vi: 'Đồ Gia Dụng',
    slug: 'household-items',
    description_en: 'Home appliances and furniture',
    description_vi: 'Đồ gia dụng và nội thất',
    cefr_level: 'A1',
    is_featured: false,
    display_order: 9,
  },
  {
    name_en: 'Housing & Real Estate',
    name_vi: 'Nhà Ở & Bất Động Sản',
    slug: 'housing-real-estate',
    description_en: 'Home, housing and real estate vocabulary',
    description_vi: 'Từ vựng về nhà ở và bất động sản',
    cefr_level: 'B1',
    is_featured: false,
    display_order: 10,
  },

  // 2. Getting Around & Environment
  {
    name_en: 'Transportation',
    name_vi: 'Giao Thông',
    slug: 'transportation',
    description_en: 'Words for vehicles, directions and getting around',
    description_vi: 'Từ vựng về phương tiện, chỉ đường và di chuyển',
    cefr_level: 'A1',
    is_featured: false,
    display_order: 11,
  },
  {
    name_en: 'Travel & Tourism',
    name_vi: 'Du Lịch & Du Lịch',
    slug: 'travel-tourism',
    description_en: 'Essential vocabulary for traveling and tourism',
    description_vi: 'Từ vựng thiết yếu cho du lịch và du lịch',
    cefr_level: 'A2',
    is_featured: true,
    display_order: 12,
  },
  {
    name_en: 'Places & Public Services',
    name_vi: 'Địa Điểm & Dịch Vụ Công Cộng',
    slug: 'places-public-services',
    description_en: 'Words for city locations, public facilities, post office, banks and civic services',
    description_vi: 'Từ vựng về các địa điểm thành phố, công trình công cộng và dịch vụ dân sinh',
    cefr_level: 'A2',
    is_featured: false,
    display_order: 13,
  },
  {
    name_en: 'Weather & Climate',
    name_vi: 'Thời Tiết & Khí Hậu',
    slug: 'weather-climate',
    description_en: 'Terms describing weather conditions, seasons, forecasts and climate',
    description_vi: 'Thuật ngữ mô tả điều kiện thời tiết, các mùa, dự báo và khí hậu',
    cefr_level: 'A1',
    is_featured: true,
    display_order: 14,
  },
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

  // 3. Health, Lifestyle & Social Life
  {
    name_en: 'Health & Medical',
    name_vi: 'Sức Khỏe & Y Tế',
    slug: 'health-medical',
    description_en: 'Medical and health-related vocabulary',
    description_vi: 'Từ vựng y khoa và liên quan đến sức khỏe',
    cefr_level: 'B1',
    is_featured: true,
    display_order: 17,
  },
  {
    name_en: 'Personal Life & Lifestyle',
    name_vi: 'Đời Sống Cá Nhân & Phong Cách Sống',
    slug: 'personal-life-lifestyle',
    description_en: 'Vocabulary for living habits, wellness, hobbies and modern lifestyle',
    description_vi: 'Từ vựng về thói quen sinh hoạt, phong cách sống hiện đại và chăm sóc bản thân',
    cefr_level: 'A2',
    is_featured: false,
    display_order: 18,
  },
  {
    name_en: 'Social Life & Activities',
    name_vi: 'Đời Sống Xã Hội & Hoạt Động',
    slug: 'social-life-activities',
    description_en: 'Vocabulary for gatherings, social events, parties and community activities',
    description_vi: 'Từ vựng về tụ họp, sự kiện xã hội, tiệc tùng và hoạt động cộng đồng',
    cefr_level: 'B1',
    is_featured: false,
    display_order: 19,
  },
  {
    name_en: 'Everyday Problems & Situations',
    name_vi: 'Tình Huống & Sự Cố Hàng Ngày',
    slug: 'everyday-problems-situations',
    description_en: 'Expressions for dealing with difficulties, emergencies, misunderstandings and repairs',
    description_vi: 'Từ vựng và cách biểu đạt khi gặp khó khăn, tình huống khẩn cấp và sự cố hàng ngày',
    cefr_level: 'B1',
    is_featured: false,
    display_order: 20,
  },
  {
    name_en: 'Sports & Fitness',
    name_vi: 'Thể Thao & Thể Hình',
    slug: 'sports-fitness',
    description_en: 'Sports activities and fitness vocabulary',
    description_vi: 'Hoạt động thể thao và từ vựng thể hình',
    cefr_level: 'A2',
    is_featured: false,
    display_order: 21,
  },
  {
    name_en: 'Music & Arts',
    name_vi: 'Âm Nhạc & Nghệ Thuật',
    slug: 'music-arts',
    description_en: 'Musical and artistic vocabulary',
    description_vi: 'Từ vựng âm nhạc và nghệ thuật',
    cefr_level: 'A2',
    is_featured: false,
    display_order: 22,
  },
  {
    name_en: 'Movies & Entertainment',
    name_vi: 'Phim Ảnh & Giải Trí',
    slug: 'movies-entertainment',
    description_en: 'Cinema and entertainment vocabulary',
    description_vi: 'Từ vựng điện ảnh và giải trí',
    cefr_level: 'A2',
    is_featured: false,
    display_order: 23,
  },

  // 4. Education, Communication & Digital Life
  {
    name_en: 'Education & School',
    name_vi: 'Giáo Dục & Trường Học',
    slug: 'education-school',
    description_en: 'Academic and educational vocabulary',
    description_vi: 'Từ vựng học thuật và giáo dục',
    cefr_level: 'A2',
    is_featured: false,
    display_order: 24,
  },
  {
    name_en: 'Communication Skills',
    name_vi: 'Kỹ Năng Giao Tiếp',
    slug: 'communication-skills',
    description_en: 'Expressions for effective communication',
    description_vi: 'Cụm từ giao tiếp hiệu quả',
    cefr_level: 'A2',
    is_featured: true,
    display_order: 25,
  },
  {
    name_en: 'Email & Letter Writing',
    name_vi: 'Email & Viết Thư',
    slug: 'email-letter-writing',
    description_en: 'Business correspondence vocabulary',
    description_vi: 'Từ vựng giao tiếp kinh doanh',
    cefr_level: 'B1',
    is_featured: false,
    display_order: 26,
  },
  {
    name_en: 'Technology & Computers',
    name_vi: 'Công Nghệ & Máy Tính',
    slug: 'technology-computers',
    description_en: 'IT and digital technology vocabulary',
    description_vi: 'Từ vựng CNTT và công nghệ số',
    cefr_level: 'B1',
    is_featured: true,
    display_order: 27,
  },
  {
    name_en: 'Internet & Social Media',
    name_vi: 'Internet & Mạng Xã Hội',
    slug: 'internet-social-media',
    description_en: 'Online and social media terminology',
    description_vi: 'Thuật ngữ trực tuyến và mạng xã hội',
    cefr_level: 'A2',
    is_featured: false,
    display_order: 28,
  },

  // 5. Workplace, Business & Professional Domains
  {
    name_en: 'Jobs & Professions',
    name_vi: 'Nghề Nghiệp',
    slug: 'jobs-professions',
    description_en: 'Occupations and work-related terms',
    description_vi: 'Nghề nghiệp và thuật ngữ liên quan đến công việc',
    cefr_level: 'A2',
    is_featured: false,
    display_order: 29,
  },
  {
    name_en: 'Business & Office',
    name_vi: 'Kinh Doanh & Văn Phòng',
    slug: 'business-office',
    description_en: 'Professional and business vocabulary',
    description_vi: 'Từ vựng chuyên nghiệp và kinh doanh',
    cefr_level: 'B1',
    is_featured: true,
    display_order: 30,
  },
  {
    name_en: 'Hiring & Recruitment',
    name_vi: 'Tuyển Dụng & Nhân Sự',
    slug: 'hiring-recruitment',
    description_en: 'Vocabulary for job postings, interviews, applications, resumes and employee hiring',
    description_vi: 'Từ vựng về đăng tuyển, phỏng vấn, hồ sơ xin việc và tuyển dụng nhân sự',
    cefr_level: 'B1',
    is_featured: true,
    display_order: 31,
  },
  {
    name_en: 'Marketing & Advertising',
    name_vi: 'Tiếp Thị & Quảng Cáo',
    slug: 'marketing-advertising',
    description_en: 'Key terms for market research, advertising campaigns, branding and consumer outreach',
    description_vi: 'Thuật ngữ về nghiên cứu thị trường, chiến dịch quảng cáo, thương hiệu và tiếp thị',
    cefr_level: 'B1',
    is_featured: true,
    display_order: 32,
  },
  {
    name_en: 'Customer Service & Complaints',
    name_vi: 'Dịch Vụ Khách Hàng & Khiếu Nại',
    slug: 'customer-service-complaints',
    description_en: 'Vocabulary for client assistance, inquiries, handling complaints, warranties and refunds',
    description_vi: 'Từ vựng về hỗ trợ khách hàng, giải quyết khiếu nại, chế độ bảo hành và hoàn tiền',
    cefr_level: 'B1',
    is_featured: true,
    display_order: 33,
  },
  {
    name_en: 'Purchasing & Procurement',
    name_vi: 'Mua Hàng & Thu Mua Doanh Nghiệp',
    slug: 'purchasing-procurement',
    description_en: 'Terms for ordering goods, vendor management, requisition, logistics and procurement',
    description_vi: 'Thuật ngữ về đặt hàng, quản lý nhà cung cấp, chuỗi cung ứng và thu mua vật tư',
    cefr_level: 'B2',
    is_featured: false,
    display_order: 34,
  },
  {
    name_en: 'Invoices & Payments',
    name_vi: 'Hóa Đơn & Thanh Toán',
    slug: 'invoices-payments',
    description_en: 'Words related to billing statements, receipts, transaction methods and payment terms',
    description_vi: 'Từ vựng về chứng từ thanh toán, hóa đơn, biên lai và điều khoản chi trả',
    cefr_level: 'B1',
    is_featured: false,
    display_order: 35,
  },
  {
    name_en: 'Money & Banking',
    name_vi: 'Tiền Tệ & Ngân Hàng',
    slug: 'money-banking',
    description_en: 'Financial and banking terms',
    description_vi: 'Thuật ngữ tài chính và ngân hàng',
    cefr_level: 'B1',
    is_featured: false,
    display_order: 36,
  },
  {
    name_en: 'Business Finance',
    name_vi: 'Tài Chính Kinh Doanh',
    slug: 'business-finance',
    description_en: 'Financial and banking vocabulary',
    description_vi: 'Từ vựng tài chính và ngân hàng',
    cefr_level: 'B2',
    is_featured: false,
    display_order: 37,
  },

  // 6. Production, Operations & Corporate Governance
  {
    name_en: 'Manufacturing & Operations',
    name_vi: 'Sản Xuất & Vận Hành',
    slug: 'manufacturing-operations',
    description_en: 'Vocabulary for factory production, assembly lines, supply chains and operational workflows',
    description_vi: 'Từ vựng về sản xuất nhà máy, dây chuyền lắp ráp, quy trình vận hành và chuỗi cung ứng',
    cefr_level: 'B2',
    is_featured: false,
    display_order: 38,
  },
  {
    name_en: 'Quality Control & Workplace Safety',
    name_vi: 'Kiểm Soát Chất Lượng & An Toàn Lao Động',
    slug: 'quality-control-workplace-safety',
    description_en: 'Standards for quality assurance, product inspection, compliance and occupational safety',
    description_vi: 'Tiêu chuẩn kiểm định chất lượng, nghiệm thu sản phẩm và an toàn vệ sinh lao động',
    cefr_level: 'B2',
    is_featured: false,
    display_order: 39,
  },
  {
    name_en: 'Contract Terms',
    name_vi: 'Điều Khoản Hợp Đồng',
    slug: 'contract-terms',
    description_en: 'Legal and contract terminology',
    description_vi: 'Thuật ngữ pháp lý và hợp đồng',
    cefr_level: 'C1',
    is_featured: false,
    display_order: 40,
  },
  {
    name_en: 'Corporate Legal & Mergers',
    name_vi: 'Pháp Lý Doanh Nghiệp & Sáp Nhập',
    slug: 'corporate-legal-mergers',
    description_en: 'Advanced terminology for corporate law, mergers, acquisitions, patents and intellectual property',
    description_vi: 'Thuật ngữ nâng cao về luật doanh nghiệp, sáp nhập & thâu tóm (M&A), bản quyền và sở hữu trí tuệ',
    cefr_level: 'C1',
    is_featured: false,
    display_order: 41,
  },

  // 7. Advanced Society, Science & Global Affairs
  {
    name_en: 'Social Issues',
    name_vi: 'Vấn Đề Xã Hội',
    slug: 'social-issues',
    description_en: 'Society and social topics vocabulary',
    description_vi: 'Từ vựng về xã hội và các vấn đề xã hội',
    cefr_level: 'B2',
    is_featured: false,
    display_order: 42,
  },
  {
    name_en: 'Politics & Government',
    name_vi: 'Chính Trị & Chính Phủ',
    slug: 'politics-government',
    description_en: 'Political and governmental vocabulary',
    description_vi: 'Từ vựng chính trị và chính phủ',
    cefr_level: 'C1',
    is_featured: false,
    display_order: 43,
  },
  {
    name_en: 'Science & Research',
    name_vi: 'Khoa Học & Nghiên Cứu',
    slug: 'science-research',
    description_en: 'Scientific and research terminology',
    description_vi: 'Thuật ngữ khoa học và nghiên cứu',
    cefr_level: 'B2',
    is_featured: false,
    display_order: 44,
  },
  {
    name_en: 'Space & Astronomy',
    name_vi: 'Vũ Trụ & Thiên Văn',
    slug: 'space-astronomy',
    description_en: 'Space and astronomy vocabulary',
    description_vi: 'Từ vựng về vũ trụ và thiên văn học',
    cefr_level: 'B2',
    is_featured: false,
    display_order: 45,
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
