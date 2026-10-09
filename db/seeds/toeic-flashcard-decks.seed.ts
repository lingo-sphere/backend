/**
 * @file toeic-flashcard-decks.seed.ts
 * @description Seed data cho Hệ thống Flashcard Decks luyện thi TOEIC quy mô 250 Units (5.000 từ vựng),
 * phân bổ chuẩn theo mô hình Ma trận: Lộ trình Target Band x Dạng bài thi (Exam Part) x Units chuẩn 20 từ.
 * Cập nhật bám sát xu hướng đề thi ETS TOEIC 2024 - 2026.
 */

import mongoose from 'mongoose';
import dns from 'dns';

export interface ToeicDeckSeed {
  name: string;
  name_vi: string;
  slug: string;
  description: string;
  description_vi: string;
  target_band: '350-500' | '500-650' | '650-800' | '800-990';
  exam_part: 'PART_1' | 'PART_2' | 'PART_3_4' | 'PART_5_6' | 'PART_7';
  module_name: string;
  module_name_vi: string;
  unit_order: number;
  topic_slug: string;
  cefr_level: string;
  tags: string[];
  tags_vi: string[];
  is_featured: boolean;
  display_order: number;
}

/**
 * Danh sách định nghĩa 250 Units chuẩn hóa cho toàn bộ chương trình luyện thi TOEIC 5.000 từ
 */
export function generate250ToeicUnits(): ToeicDeckSeed[] {
  const units: ToeicDeckSeed[] = [];

  // =========================================================================
  // 1. BAND 350 - 500: FOUNDATION (50 Units = 1.000 từ)
  // =========================================================================

  // Part 1: Visual & Action Vocabulary (Units 1 - 15)
  const p1Topics = [
    { en: 'Body Movements & Workplace Actions', vi: 'Động Tác Cơ Thể & Hành Động Công Sở', topic: 'daily-communication' },
    { en: 'Objects, Equipment & Worksites', vi: 'Đồ Vật, Phương Tiện & Công Trường', topic: 'manufacturing-operations' },
    { en: 'Spatial Arrangements & Display States', vi: 'Trạng Thái Sắp Đặt & Không Gian', topic: 'shopping-retail' },
    { en: 'Pedestrians, Streets & Crossings', vi: 'Người Đi Bộ, Đường Phố & Giao Lộ', topic: 'transportation' },
    { en: 'Warehouse Carts & Unloading Cargo', vi: 'Xe Đẩy Kho Hàng & Bốc Dỡ Hàng Hóa', topic: 'purchasing-procurement' },
    { en: 'Outdoor Parks & Public Spaces', vi: 'Công Viên & Không Gian Công Cộng', topic: 'nature-environment' },
    { en: 'Construction Sites & Building Repairs', vi: 'Công Trường Thi Công & Sửa Chữa', topic: 'manufacturing-operations' },
    { en: 'Store Displays & Merchandise Shelves', vi: 'Kệ Trưng Bày & Quầy Hàng Bán Lẻ', topic: 'shopping-retail' },
    { en: 'Cafes, Dining Counters & Seating', vi: 'Quầy Quán Cà Phê & Chỗ Ngồi Ăn Uống', topic: 'food-restaurants' },
    { en: 'Office Desks & Computer Workstations', vi: 'Bàn Làm Việc & Máy Tính Văn Phòng', topic: 'business-office' },
    { en: 'Conference Rooms & Audience Seating', vi: 'Phòng Hội Nghị & Hàng Ghế Thính Giả', topic: 'business-office' },
    { en: 'Airport Terminals & Baggage Carousels', vi: 'Nhà Ga Sân Bay & Băng Chuyền Hành Lý', topic: 'travel-tourism' },
    { en: 'Vehicles, Parking Lots & Garages', vi: 'Phương Tiện & Bãi Đỗ Xe Tòa Nhà', topic: 'transportation' },
    { en: 'Port Docks & Shipping Containers', vi: 'Bến Cảng Vận Tải & Thùng Container', topic: 'transportation' },
    { en: 'Indoor Corridors, Stairs & Elevators', vi: 'Hành Lang Tòa Nhà, Cầu Thang & Thang Máy', topic: 'places-public-services' },
  ];

  p1Topics.forEach((t, idx) => {
    const order = idx + 1;
    units.push({
      name: `Unit ${order}: Part 1 - ${t.en}`,
      name_vi: `Unit ${order}: Part 1 - ${t.vi}`,
      slug: `toeic-350-p1-u${order}`,
      description: `Targeted vocabulary and visual contexts for TOEIC Part 1 photo questions: ${t.en}`,
      description_vi: `Từ vựng và ngữ cảnh tranh ảnh trọng tâm Part 1 đề thi TOEIC: ${t.vi}`,
      target_band: '350-500',
      exam_part: 'PART_1',
      module_name: 'Part 1: Visual & Action Vocabulary',
      module_name_vi: 'Part 1: Từ Vựng Tranh Ảnh & Hành Động',
      unit_order: order,
      topic_slug: t.topic,
      cefr_level: 'A2',
      tags: ['TOEIC', 'BAND_350_500', 'PART_1'],
      tags_vi: ['TOEIC', 'Mục tiêu 350-500', 'Part 1'],
      is_featured: order === 1,
      display_order: order,
    });
  });

  // Part 2: Question & Response Cues (Units 16 - 30)
  const p2Topics = [
    { en: 'Directions, Bus Stops & Transit Lines', vi: 'Chỉ Đường, Trạm Xe Buýt & Tuyến Di Chuyển', topic: 'transportation' },
    { en: 'Schedules, Delays & Rescheduling', vi: 'Lịch Trình, Hoãn Họp & Dời Lịch Hẹn', topic: 'time-dates-daily-routines' },
    { en: 'Office Locations, Floors & Rooms', vi: 'Vị Trí Phòng Ban, Tầng Lầu & Không Gian', topic: 'places-public-services' },
    { en: 'Colleague Names, Titles & Positions', vi: 'Tên Gọi Đồng Nghiệp, Chức Danh & Vị Trí', topic: 'jobs-professions' },
    { en: 'Equipment Troubleshooting & Repairs', vi: 'Báo Hỏng Hóc Máy Móc & Yêu Cầu Sửa Chữa', topic: 'everyday-problems-situations' },
    { en: 'Confirming Deliveries & Mail Shipments', vi: 'Xác Nhận Đơn Hàng & Thư Tín Vận Chuyển', topic: 'purchasing-procurement' },
    { en: 'Lunch Invitations & Food Choices', vi: 'Rủ Đi Ăn Trưa & Lựa Chọn Đồ Ăn', topic: 'food-restaurants' },
    { en: 'Prices, Payment Methods & Receipts', vi: 'Hỏi Giá Cả, Phương Thức Thanh Toán & Hóa Đơn', topic: 'money-banking' },
    { en: 'Weather Conditions & Travel Advisory', vi: 'Thời Tiết Mưa Bão & Khuyến Cáo Đi Lại', topic: 'weather-climate' },
    { en: 'Meeting Invitations & Availability', vi: 'Mời Dự Họp & Xác Nhận Thời Gian Rảnh', topic: 'daily-communication' },
    { en: 'Computer Logins & Passwords', vi: 'Đăng Nhập Máy Tính & Mật Khẩu Truy Cập', topic: 'technology-computers' },
    { en: 'Feedback, Opinions & Preferences', vi: 'Ý Kiến Đóng Góp & Sở Thích Cá Nhân', topic: 'communication-skills' },
    { en: 'Store Operating Hours & Closures', vi: 'Giờ Mở Cửa Cửa Hàng & Ngày Nghỉ Lễ', topic: 'shopping-retail' },
    { en: 'Event Tickets & Seating Requests', vi: 'Vé Tham Dự Sự Kiện & Yêu Cầu Chỗ Ngồi', topic: 'social-life-activities' },
    { en: 'Emergency Alerts & Routine Drills', vi: 'Cảnh Báo Khẩn Cấp & Diễn Tập Định Kỳ', topic: 'quality-control-workplace-safety' },
  ];

  p2Topics.forEach((t, idx) => {
    const order = idx + 16;
    units.push({
      name: `Unit ${order}: Part 2 - ${t.en}`,
      name_vi: `Unit ${order}: Part 2 - ${t.vi}`,
      slug: `toeic-350-p2-u${order}`,
      description: `Listening cues and response vocabulary for TOEIC Part 2 dialogues: ${t.en}`,
      description_vi: `Phản xạ nghe hiểu và từ vựng câu hỏi - trả lời Part 2: ${t.vi}`,
      target_band: '350-500',
      exam_part: 'PART_2',
      module_name: 'Part 2: Question & Response Cues',
      module_name_vi: 'Part 2: Phản Xạ Hỏi Đáp Part 2',
      unit_order: order,
      topic_slug: t.topic,
      cefr_level: 'A2',
      tags: ['TOEIC', 'BAND_350_500', 'PART_2'],
      tags_vi: ['TOEIC', 'Mục tiêu 350-500', 'Part 2'],
      is_featured: false,
      display_order: order,
    });
  });

  // Part 5: Core Workplace Grammar & Foundational Nouns (Units 31 - 50)
  const p5Topics = [
    { en: 'Office Stationery & Basic Supplies', vi: 'Văn Phòng Phẩm & Dụng Cụ Cơ Bản', topic: 'business-office' },
    { en: 'Dining Orders & Restaurant Staff', vi: 'Đặt Bàn Nhà Hàng & Nhân Viên Phục Vụ', topic: 'food-restaurants' },
    { en: 'Public Signage & Building Facilities', vi: 'Biển Báo Công Cộng & Tiện Ích Tòa Nhà', topic: 'places-public-services' },
    { en: 'Numbers, Currency & Basic Costs', vi: 'Chữ Số, Tiền Tệ & Chi Phí Căn Bản', topic: 'money-banking' },
    { en: 'Days, Months & Calendar Periods', vi: 'Thứ Ngày, Tháng Năm & Các Mốc Thời Gian', topic: 'time-dates-daily-routines' },
    { en: 'Personal Info, Profiles & IDs', vi: 'Thông Tin Cá Nhân, Hồ Sơ & Thẻ Căn Cước', topic: 'daily-communication' },
    { en: 'Common Job Titles in Small Businesses', vi: 'Chức Danh Công Việc Thường Gặp', topic: 'jobs-professions' },
    { en: 'Basic Clothes & Workplace Dress Code', vi: 'Trang Phục Đi Làm & Quy Định Ăn Mặc', topic: 'clothes-fashion-accessories' },
    { en: 'Health Symptoms & Pharmacy Visits', vi: 'Triệu Chứng Sức Khỏe & Mua Thuốc Tây', topic: 'health-medical' },
    { en: 'Apartment Rentals & House Moving', vi: 'Thuê Căn Hộ & Chuyển Chỗ Ở', topic: 'housing-real-estate' },
    { en: 'Supermarkets, Groceries & Receipts', vi: 'Siêu Thị, Hàng Tiêu Dùng & Hóa Đơn Lẻ', topic: 'shopping-retail' },
    { en: 'Hotel Check-ins & Keycards', vi: 'Nhận Phòng Khách Sạn & Thẻ Từ Cửa', topic: 'travel-tourism' },
    { en: 'Emails, Letters & Envelopes', vi: 'Gửi Thư Điện Tử, Thư Tay & Phong Bì', topic: 'daily-communication' },
    { en: 'Describing Weather & Daily Seasons', vi: 'Mô Tả Thời Tiết & Các Mùa Trong Năm', topic: 'weather-climate' },
    { en: 'Family, Greetings & Daily Introductions', vi: 'Chào Hỏi Xã Giao & Giới Thiệu Bản Thân', topic: 'social-life-activities' },
    { en: 'Electronic Appliances & Charging Cables', vi: 'Thiết Bị Điện Gia Dụng & Dây Sạc', topic: 'technology-computers' },
    { en: 'Common Adjectives for Size & Quality', vi: 'Tính Từ Miêu Tả Kích Thước & Chất Lượng', topic: 'communication-skills' },
    { en: 'Basic Action Verbs in the Office', vi: 'Động Từ Thao Tác Hằng Ngày Tại Văn Phòng', topic: 'business-office' },
    { en: 'Basic Spatial Prepositions in Questions', vi: 'Giới Từ Chỉ Vị Trí Căn Bản', topic: 'places-public-services' },
    { en: 'Basic Quantifiers & Measurement Units', vi: 'Từ Chỉ Số Lượng & Đơn Vị Đo Lường', topic: 'business-office' },
  ];

  p5Topics.forEach((t, idx) => {
    const order = idx + 31;
    units.push({
      name: `Unit ${order}: Part 5 - ${t.en}`,
      name_vi: `Unit ${order}: Part 5 - ${t.vi}`,
      slug: `toeic-350-p5-u${order}`,
      description: `Grammar blanks and foundational workplace vocabulary for Part 5: ${t.en}`,
      description_vi: `Từ loại và từ vựng công sở căn bản trong bài điền câu Part 5: ${t.vi}`,
      target_band: '350-500',
      exam_part: 'PART_5_6',
      module_name: 'Part 5: Core Workplace Grammar & Objects',
      module_name_vi: 'Part 5: Ngữ Pháp & Vật Dụng Công Sở Căn Bản',
      unit_order: order,
      topic_slug: t.topic,
      cefr_level: 'A2',
      tags: ['TOEIC', 'BAND_350_500', 'PART_5'],
      tags_vi: ['TOEIC', 'Mục tiêu 350-500', 'Part 5'],
      is_featured: false,
      display_order: order,
    });
  });

  // =========================================================================
  // 2. BAND 500 - 650: INTERMEDIATE (75 Units = 1.500 từ)
  // =========================================================================

  // Part 3-4: Modern Workplace, Operations & Dialogue Situations (Units 51 - 85)
  const p34Topics = [
    { en: 'Digital Workplace & Remote Collaboration (2025-2026)', vi: 'Làm Việc Từ Xa & Họp Trực Tuyến Số (Xu Hướng 2025-2026)', topic: 'technology-computers' },
    { en: 'Recruitment, Screening & Resumes', vi: 'Tuyển Dụng, Sàng Lọc & Hồ Sơ Ứng Viên', topic: 'hiring-recruitment' },
    { en: 'Procurement, Suppliers & Stock Levels', vi: 'Mua Sắm, Nhà Cung Ứng & Hàng Tồn Kho', topic: 'purchasing-procurement' },
    { en: 'Customer Care, Warranties & Defect Claims', vi: 'Chăm Sóc Khách Hàng, Bảo Hành & Đổi Trả', topic: 'customer-service-complaints' },
    { en: 'Product Campaigns & Promotional Strategies', vi: 'Chiến Dịch Tiếp Thị & Khuyến Mãi Sản Phẩm', topic: 'marketing-advertising' },
    { en: 'Corporate Travel, Flights & Lodging', vi: 'Đi Công Tác, Chuyến Bay & Lưu Trú', topic: 'travel-tourism' },
    { en: 'Contracts, Clauses & Signatures', vi: 'Hợp Đồng Kinh Doanh & Ký Kết Văn Bản', topic: 'contract-terms' },
    { en: 'Invoicing, Billing & Electronic Payments', vi: 'Lập Hóa Đơn, Đối Soát & Thanh Toán Điện Tử', topic: 'invoices-payments' },
    { en: 'Staff Training & Skill Workshops', vi: 'Đào Tạo Nhân Viên & Hội Thảo Kỹ Năng', topic: 'education-school' },
    { en: 'Office Relocation & Space Planning', vi: 'Chuyển Văn Phòng & Bố Trí Không Gian', topic: 'business-office' },
    { en: 'Marketing Surveys & Focus Groups', vi: 'Khảo Sát Khách Hàng & Nhóm Khảo Sát', topic: 'marketing-advertising' },
    { en: 'Software Upgrades & IT Helpdesk', vi: 'Cập Nhật Phần Mềm & Bộ Phận Hỗ Trợ IT', topic: 'technology-computers' },
    { en: 'Employee Compensation & Perks', vi: 'Lương Bổng & Phúc Lợi Nhân Sự', topic: 'hiring-recruitment' },
    { en: 'Sales Targets & Quarterly Quotas', vi: 'Chỉ Tiêu Bán Hàng & Doanh Số Quý', topic: 'business-finance' },
    { en: 'Warehouse Logistics & Parcel Shipping', vi: 'Kho Vận & Vận Chuyển Bưu Kiện', topic: 'transportation' },
    { en: 'Client Inquiries & Quote Requests', vi: 'Khách Hàng Hỏi Thông Tin & Yêu Cầu Báo Giá', topic: 'customer-service-complaints' },
    { en: 'Corporate Events & Annual Banquets', vi: 'Sự Kiện Công Ty & Tiệc Chiêu Đãi Hằng Năm', topic: 'food-restaurants' },
    { en: 'Performance Appraisals & Promotions', vi: 'Đánh Giá Hiệu Suất & Thăng Chức', topic: 'hiring-recruitment' },
    { en: 'Vendor Negotiations & Bulk Discounts', vi: 'Đàm Phán Nhà Cung Cấp & Chiết Khấu Số Lượng', topic: 'purchasing-procurement' },
    { en: 'Store Openings & Ribbon Cutting', vi: 'Khai Trương Cửa Hàng & Cắt Băng Khánh Thành', topic: 'shopping-retail' },
    { en: 'Conference Registrations & Badges', vi: 'Đăng Ký Hội Nghị & Thẻ Đeo Đại Biểu', topic: 'social-life-activities' },
    { en: 'Workplace Safety Equipment & Helmets', vi: 'Trang Bị Bảo Hộ Lao Động & Mũ Bảo Hiểm', topic: 'quality-control-workplace-safety' },
    { en: 'Banking Transactions & Wire Transfers', vi: 'Giao Dịch Ngân Hàng & Chuyển Tiền Điện Tử', topic: 'money-banking' },
    { en: 'Product Demonstrations & Showrooms', vi: 'Trình Diễn Sản Phẩm & Phòng Trưng Bày', topic: 'marketing-advertising' },
    { en: 'Airport Flight Cancellations & Gates', vi: 'Hủy Chuyến Bay & Cổng Lên Máy Bay', topic: 'travel-tourism' },
    { en: 'Courier Services & Express Deliveries', vi: 'Dịch Vụ Chuyển Phát Nhanh', topic: 'transportation' },
    { en: 'Budget Proposals & Expense Approvals', vi: 'Đề Xuất Ngân Sách & Phê Duyệt Chi Phí', topic: 'business-finance' },
    { en: 'Office Routine Meetings & Agendas', vi: 'Cuộc Họp Định Kỳ & Biên Bản Cuộc Họp', topic: 'business-office' },
    { en: 'Catering Services & Corporate Lunches', vi: 'Dịch Vụ Cung Cấp Suất Ăn Công Sở', topic: 'food-restaurants' },
    { en: 'Client Presentations & Slide Decks', vi: 'Thuyết Trình Khách Hàng & Trang Trình Chiếu', topic: 'communication-skills' },
    { en: 'Internship Programs & University Outreach', vi: 'Chương Trình Thực Tập & Tuyển Dụng Sinh Viên', topic: 'education-school' },
    { en: 'Product Packaging & Eco-friendly Labels', vi: 'Bao Bì Sản Phẩm & Nhãn Thân Thiện Môi Trường', topic: 'nature-environment' },
    { en: 'Hotel Amenities & Business Lounges', vi: 'Tiện Ích Khách Sạn & Phòng Chờ Thương Gia', topic: 'travel-tourism' },
    { en: 'Online Customer Reviews & Ratings', vi: 'Đánh Giá Khách Hàng Trực Tuyến & Sao Xếp Hạng', topic: 'shopping-retail' },
    { en: 'Team Building Activities & Company Retreats', vi: 'Hoạt Động Gắn Kết Đội Ngũ & Dã Ngoại Công Ty', topic: 'social-life-activities' },
  ];

  p34Topics.forEach((t, idx) => {
    const order = idx + 51;
    units.push({
      name: `Unit ${order}: Part 3-4 - ${t.en}`,
      name_vi: `Unit ${order}: Part 3-4 - ${t.vi}`,
      slug: `toeic-500-p34-u${order}`,
      description: `Workplace dialogue and talk vocabulary for TOEIC Part 3 & 4: ${t.en}`,
      description_vi: `Từ vựng hội thoại và bài nói công sở Part 3 & 4: ${t.vi}`,
      target_band: '500-650',
      exam_part: 'PART_3_4',
      module_name: 'Part 3-4: Modern Digital Workplace & Operations',
      module_name_vi: 'Part 3-4: Hội Thoại Công Sở Số & Vận Hành',
      unit_order: order,
      topic_slug: t.topic,
      cefr_level: 'B1',
      tags: ['TOEIC', 'BAND_500_650', 'PART_3_4'],
      tags_vi: ['TOEIC', 'Mục tiêu 500-650', 'Part 3-4'],
      is_featured: order === 51,
      display_order: order,
    });
  });

  // Part 5-6: ETS Collocations, Transitions & Prepositions (Units 86 - 110)
  const p56Topics = [
    { en: 'High-Frequency Business Verb Collocations I', vi: 'Cụm Động Từ Thương Mại Kinh Điển I', topic: 'business-office' },
    { en: 'High-Frequency Business Verb Collocations II', vi: 'Cụm Động Từ Thương Mại Kinh Điển II', topic: 'business-office' },
    { en: 'Adjective & Fixed Preposition Pairings I', vi: 'Cặp Tính Từ & Giới Từ Cố Định I', topic: 'communication-skills' },
    { en: 'Adjective & Fixed Preposition Pairings II', vi: 'Cặp Tính Từ & Giới Từ Cố Định II', topic: 'communication-skills' },
    { en: 'Logical Connectors & Transitional Adverbs', vi: 'Liên Từ & Trạng Từ Chuyển Ý Đoạn Văn', topic: 'daily-communication' },
    { en: 'Noun-Preposition Combinations in Part 5', vi: 'Cụm Danh Từ Đi Kèm Giới Từ Thường Gặp', topic: 'business-office' },
    { en: 'Confusing Word Pairs in ETS Grammar', vi: 'Các Cặp Từ Dễ Nhầm Lẫn Trong Đề ETS', topic: 'communication-skills' },
    { en: 'Time Adverbs & Frequency Modifiers', vi: 'Trạng Từ Chỉ Thời Gian & Tần Suất', topic: 'time-dates-daily-routines' },
    { en: 'Expressions of Cause, Effect & Contrast', vi: 'Cụm Từ Chỉ Nguyên Nhân, Kết Quả & Tương Phản', topic: 'daily-communication' },
    { en: 'Conditional Conjunctions & Exceptions', vi: 'Liên Từ Điều Kiện & Ngoại Lệ (Unless, Provided)', topic: 'contract-terms' },
    { en: 'Workplace Prefixes & Suffixes (Word Forms)', vi: 'Tiền Tố & Hậu Tố Tạo Từ Loại Công Sở', topic: 'education-school' },
    { en: 'Business Phrasal Verbs in Office Contexts', vi: 'Cụm Động Từ Phrasal Verbs Thông Dụng', topic: 'business-office' },
    { en: 'Agreement & Approval Verbs in Memos', vi: 'Động Từ Đồng Thuận & Chấp Thuận Trong Bản Ghi Nhớ', topic: 'communication-skills' },
    { en: 'Quantitative & Approximate Adverbs', vi: 'Trạng Từ Ước Lượng Số Lượng (Approximately, Roughly)', topic: 'business-finance' },
    { en: 'Evaluation & Recommendation Modifiers', vi: 'Từ Bổ Nghĩa Đánh Giá & Đề Xuất (Highly, Strongly)', topic: 'communication-skills' },
    { en: 'Verbs Requiring Subjunctive Mood', vi: 'Động Từ Cầu Khiến (Suggest, Recommend, Require)', topic: 'business-office' },
    { en: 'Legal & Policy Conformance Terms', vi: 'Thuật Ngữ Tuân Thủ Chính Sách & Quy Định', topic: 'contract-terms' },
    { en: 'Urgency & Priority Descriptors', vi: 'Từ Miêu Tả Mức Độ Khẩn Cấp & Ưu Tiên', topic: 'emotions-feelings-personality' },
    { en: 'Financial Reporting Modifiers', vi: 'Từ Bổ Nghĩa Tăng Giảm Doanh Thu (Substantially)', topic: 'business-finance' },
    { en: 'Customer Satisfaction Adjectives', vi: 'Tính Từ Đánh Giá Mức Độ Hài Lòng Khách Hàng', topic: 'customer-service-complaints' },
    { en: 'Meeting Scheduling & Adjustment Phrases', vi: 'Cụm Từ Sắp Xếp & Điều Chỉnh Giờ Họp', topic: 'time-dates-daily-routines' },
    { en: 'Formal Polite Requests & Instructions', vi: 'Câu Đề Nghị Lịch Sự & Hướng Dẫn Nghiệp Vụ', topic: 'daily-communication' },
    { en: 'Job Qualification & Skill Adjectives', vi: 'Tính Từ Chỉ Bằng Cấp & Năng Lực Ứng Viên', topic: 'hiring-recruitment' },
    { en: 'Product Quality & Reliability Terms', vi: 'Từ Vựng Chất Lượng & Độ Bền Sản Phẩm', topic: 'quality-control-workplace-safety' },
    { en: 'Notice & Announcement Transition Fillers', vi: 'Từ Nối Chuyển Đoạn Trong Thông Báo Part 6', topic: 'places-public-services' },
  ];

  p56Topics.forEach((t, idx) => {
    const order = idx + 86;
    units.push({
      name: `Unit ${order}: Part 5-6 - ${t.en}`,
      name_vi: `Unit ${order}: Part 5-6 - ${t.vi}`,
      slug: `toeic-500-p56-u${order}`,
      description: `Grammar blanks, collocations, and logical transitions for Part 5 & 6: ${t.en}`,
      description_vi: `Cụm từ cố định, ngữ pháp và liên từ điền câu Part 5 & 6: ${t.vi}`,
      target_band: '500-650',
      exam_part: 'PART_5_6',
      module_name: 'Part 5-6: ETS Must-Know Collocations & Transitions',
      module_name_vi: 'Part 5-6: Cụm Từ Cố Định & Liên Từ Hay Gặp',
      unit_order: order,
      topic_slug: t.topic,
      cefr_level: 'B1',
      tags: ['TOEIC', 'BAND_500_650', 'PART_5_6'],
      tags_vi: ['TOEIC', 'Mục tiêu 500-650', 'Part 5-6'],
      is_featured: false,
      display_order: order,
    });
  });

  // Part 7: Single Passages & Workplace Memos (Units 111 - 125)
  const p7SingleTopics = [
    { en: 'Internal Company Memos & Policy Updates', vi: 'Bản Ghi Nhớ Nội Bộ & Cập Nhật Chính Sách', topic: 'business-office' },
    { en: 'Email Confirmations & Business Requests', vi: 'Email Xác Nhận Đơn Hàng & Đề Nghị Hợp Tác', topic: 'daily-communication' },
    { en: 'Job Advertisements & Position Overviews', vi: 'Thông Báo Tuyển Dụng & Mô Tả Vị Trí', topic: 'hiring-recruitment' },
    { en: 'Event Flyers & Conference Invitations', vi: 'Tờ Rơi Sự Kiện & Thư Mời Hội Nghị', topic: 'marketing-advertising' },
    { en: 'Product Warranty Cards & User Manuals', vi: 'Phiếu Bảo Hành Sản Phẩm & Hướng Dẫn Sử Dụng', topic: 'customer-service-complaints' },
    { en: 'Billing Invoices & Order Summaries', vi: 'Hóa Đơn Thu Phí & Tóm Tắt Đơn Đặt Hàng', topic: 'invoices-payments' },
    { en: 'Facility Maintenance & Utility Notices', vi: 'Thông Báo Bảo Trì Cơ Sở & Tiện Ích', topic: 'places-public-services' },
    { en: 'Travel Itineraries & Tour Packages', vi: 'Lịch Trình Du Lịch & Gói Tham Quan', topic: 'travel-tourism' },
    { en: 'Customer Survey Questionnaires', vi: 'Bảng Câu Hỏi Khảo Sát Ý Kiến Khách Hàng', topic: 'marketing-advertising' },
    { en: 'Press Releases & Company Achievements', vi: 'Thông Cáo Báo Chí & Thành Tựu Doanh Nghiệp', topic: 'business-office' },
    { en: 'Catering Menus & Event Schedules', vi: 'Thực Đơn Tiệc & Khung Giờ Sự Kiện', topic: 'food-restaurants' },
    { en: 'Store Clearance Sale Announcements', vi: 'Thông Báo Đại Hạ Giá Xả Kho', topic: 'shopping-retail' },
    { en: 'Workplace Health & Vaccination Bulletins', vi: 'Bản Tin Sức Khỏe & Lịch Tiêm Chủng Cơ Quan', topic: 'health-medical' },
    { en: 'Online Order Tracking Status Emails', vi: 'Email Cập Nhật Trạng Thái Giao Hàng Trực Tuyến', topic: 'transportation' },
    { en: 'Apartment Lease Terms & Rental Guidelines', vi: 'Điều Khoản Thuê Căn Hộ & Quy Định Ban Quản Lý', topic: 'housing-real-estate' },
  ];

  p7SingleTopics.forEach((t, idx) => {
    const order = idx + 111;
    units.push({
      name: `Unit ${order}: Part 7 - ${t.en}`,
      name_vi: `Unit ${order}: Part 7 - ${t.vi}`,
      slug: `toeic-500-p7-u${order}`,
      description: `Reading comprehension and text analysis for TOEIC Part 7 single passages: ${t.en}`,
      description_vi: `Đọc hiểu đoạn văn đơn và thư tín thương mại Part 7: ${t.vi}`,
      target_band: '500-650',
      exam_part: 'PART_7',
      module_name: 'Part 7: Single Passages & Workplace Correspondence',
      module_name_vi: 'Part 7: Đoạn Văn Đơn & Thư Tín Công Sở',
      unit_order: order,
      topic_slug: t.topic,
      cefr_level: 'B1',
      tags: ['TOEIC', 'BAND_500_650', 'PART_7'],
      tags_vi: ['TOEIC', 'Mục tiêu 500-650', 'Part 7'],
      is_featured: false,
      display_order: order,
    });
  });

  // =========================================================================
  // 3. BAND 650 - 800: ADVANCED (75 Units = 1.500 từ)
  // =========================================================================

  // Part 3-4: Advanced Business, Governance & Supply Chain (Units 126 - 155)
  const p34AdvTopics = [
    { en: 'Financial Statements, Balance Sheets & Audits', vi: 'Báo Cáo Tài Chính, Bảng Cân Đối & Kiểm Toán', topic: 'business-finance' },
    { en: 'Board of Directors & Governance Resolutions', vi: 'Hội Đồng Quản Trị & Nghị Quyết Doanh Nghiệp', topic: 'business-office' },
    { en: 'Assembly Lines, Automation & Plant Safety', vi: 'Dây Chuyền Sản Xuất, Tự Động Hóa & An Toàn', topic: 'quality-control-workplace-safety' },
    { en: 'Smart Logistics & Supply Chain Tracking (2025-2026)', vi: 'Logistics Thông Minh & Theo Dõi Chuỗi Cung Ứng', topic: 'transportation' },
    { en: 'Fiscal Year Forecasts & Budget Deficits', vi: 'Dự Báo Năm Tài Khóa & Thâm Hụt Ngân Sách', topic: 'business-finance' },
    { en: 'Corporate Restructuring & Branch Consolidation', vi: 'Tái Cấu Trúc Tập Đoàn & Hợp Nhất Chi Nhánh', topic: 'business-office' },
    { en: 'Shareholder Dividends & Equity Portfolios', vi: 'Cổ Tức Cổ Đông & Danh Mục Vốn Cổ Phần', topic: 'business-finance' },
    { en: 'Environmental Standards & Carbon Emission Audits', vi: 'Quy Chuẩn Môi Trường & Kiểm Kê Khí Thải', topic: 'nature-environment' },
    { en: 'Product Patent Applications & IP Filings', vi: 'Hồ Sơ Xin Bằng Sáng Chế & Sở Hữu Trí Tuệ', topic: 'corporate-legal-mergers' },
    { en: 'Manufacturing Quality Control & Defect Ratios', vi: 'Kiểm Soát Chất Lượng Sản Xuất & Tỷ Lệ Lỗi', topic: 'quality-control-workplace-safety' },
    { en: 'Port Customs Clearance & Tariff Regulations', vi: 'Thủ Tục Thông Quan Cảng & Thuế Quan Xuất Nhập Khẩu', topic: 'transportation' },
    { en: 'Cross-Border Mergers & Joint Ventures', vi: 'Sáp Nhập Xuyên Biên Giới & Doanh Nghiệp Liên Doanh', topic: 'corporate-legal-mergers' },
    { en: 'Corporate Philanthropy & Social Responsibility', vi: 'Hoạt Động Thiện Nguyện Doanh Nghiệp & Trách Nhiệm Xã Hội', topic: 'social-life-activities' },
    { en: 'Asset Depreciation & Capital Expenditure', vi: 'Khấu Hao Tài Sản & Chi Phí Đầu Tư Tài Sản Cố Định', topic: 'business-finance' },
    { en: 'Executive Leadership Summits & Keynote Speeches', vi: 'Hội Nghị Lãnh Đạo Cấp Cao & Bài Phát Biểu Khóa', topic: 'communication-skills' },
    { en: 'Industrial Automation & Robotics Maintenance', vi: 'Bảo Trì Robot Công Nghiệp & Dây Chuyền Tự Động', topic: 'technology-computers' },
    { en: 'Supply Chain Disruption & Contingency Routing', vi: 'Đứt Gãy Cung Ứng & Định Tuyến Vận Tải Dự Phòng', topic: 'transportation' },
    { en: 'Credit Rating Reviews & Bond Issuances', vi: 'Đánh Giá Xếp Hạng Tín Nhiệm & Phát Hành Trái Phiếu', topic: 'business-finance' },
    { en: 'Labor Union Negotiations & Collective Bargaining', vi: 'Đàm Phán Công Đoàn & Thỏa Ước Lao Động Tập Thể', topic: 'contract-terms' },
    { en: 'Energy Efficiency & Renewable Factory Systems', vi: 'Hiệu Quả Năng Lượng & Nhà Máy Năng Lượng Xanh', topic: 'nature-environment' },
    { en: 'Quarterly Earning Conference Calls', vi: 'Hội Nghị Trực Tuyến Công Bố Kết Quả Kinh Doanh Quý', topic: 'business-finance' },
    { en: 'Warehouse Automated Storage & Retrieval (ASRS)', vi: 'Hệ Thống Lưu Trữ & Truy Xuất Kho Tự Động', topic: 'manufacturing-operations' },
    { en: 'Public Relations Crisis Management', vi: 'Quản Trị Khủng Hoảng Truyền Thông Công Chúng', topic: 'marketing-advertising' },
    { en: 'Currency Fluctuations & Foreign Exchange Risk', vi: 'Biến Động Tỷ Giá & Rủi Ro Hối Đoái', topic: 'business-finance' },
    { en: 'Supply Chain Sustainability & Green Audits', vi: 'Tính Bền Vững Cung Ứng & Kiểm Toán Xanh', topic: 'nature-environment' },
    { en: 'Research & Development (R&D) Grants', vi: 'Tài Trợ Nghiên Cứu & Phát Triển Sản Phẩm Mới', topic: 'education-school' },
    { en: 'Commercial Arbitration & Dispute Settlement', vi: 'Trọng Tài Thương Mại & Giải Quyết Bất Đồng', topic: 'corporate-legal-mergers' },
    { en: 'Wholesale Commodity Trading & Futures', vi: 'Giao Dịch Hàng Hóa Bán Buôn & Hợp Đồng Tương Lai', topic: 'purchasing-procurement' },
    { en: 'Corporate Compliance & Whistleblower Policies', vi: 'Tuân Thủ Quy Chuẩn & Chính Sách Tố Giác Nội Bộ', topic: 'quality-control-workplace-safety' },
    { en: 'High-Tech Cloud Infrastructure & Data Centers', vi: 'Hạ Tầng Điện Toán Đám Mây & Trung Tâm Dữ Liệu', topic: 'technology-computers' },
  ];

  p34AdvTopics.forEach((t, idx) => {
    const order = idx + 126;
    units.push({
      name: `Unit ${order}: Part 3-4 - ${t.en}`,
      name_vi: `Unit ${order}: Part 3-4 - ${t.vi}`,
      slug: `toeic-650-p34-u${order}`,
      description: `Advanced business dialogues, governance, and supply chain talks: ${t.en}`,
      description_vi: `Hội thoại quản trị cấp cao, tài chính và vận hành chuỗi cung ứng: ${t.vi}`,
      target_band: '650-800',
      exam_part: 'PART_3_4',
      module_name: 'Part 3-4: Advanced Business, Governance & Supply Chain',
      module_name_vi: 'Part 3-4: Quản Trị Cấp Cao, Tài Chính & Chuỗi Cung Ứng',
      unit_order: order,
      topic_slug: t.topic,
      cefr_level: 'B2',
      tags: ['TOEIC', 'BAND_650_800', 'PART_3_4'],
      tags_vi: ['TOEIC', 'Mục tiêu 650-800', 'Part 3-4'],
      is_featured: false,
      display_order: order,
    });
  });

  // Part 7: Double Passages & Complex Commercial Texts (Units 156 - 190)
  const p7DoubleTopics = [
    { en: 'Commercial Real Estate & Commercial Lease Terms', vi: 'Thuê Mặt Bằng Kinh Doanh & Điều Khoản Cho Thuê', topic: 'housing-real-estate' },
    { en: 'Project Bidding, Contracting & Vendor Selection', vi: 'Đấu Thầu Dự Án, Ký Kết Hợp Đồng & Chọn Nhà Thầu', topic: 'contract-terms' },
    { en: 'Corporate Restructuring & Internal Announcements', vi: 'Tái Cấu Trúc Doanh Nghiệp & Bổ Nhiệm Lãnh Đạo', topic: 'business-office' },
    { en: 'Email Thread Cross-Referencing Order Cancellations', vi: 'Chuỗi Email Đối Chiếu Hủy Đơn Hàng & Đền Bù', topic: 'daily-communication' },
    { en: 'Conference Program & Schedule Alteration Memos', vi: 'Chương Trình Hội Thảo & Thông Báo Đổi Lịch', topic: 'business-office' },
    { en: 'Service Level Agreements (SLA) & Penalty Clauses', vi: 'Cam Kết Chất Lượng Dịch Vụ & Điều Khoản Phạt', topic: 'contract-terms' },
    { en: 'Construction Bids & Architectural Specifications', vi: 'Hồ Sơ Dự Thầu Xây Dựng & Bản Vẽ Thiết Kế', topic: 'manufacturing-operations' },
    { en: 'Supplier Invoices & Warehouse Delivery Discrepancies', vi: 'Hóa Đơn Nhà Cung Cấp & Biên Bản Lệch Hàng Kho', topic: 'invoices-payments' },
    { en: 'Employee Performance Review & Promotion Nomination', vi: 'Đánh Giá Hiệu Suất & Đề Cử Thăng Chức Ban Giám Đốc', topic: 'hiring-recruitment' },
    { en: 'Product Recall Notices & Customer Reimbursement Memos', vi: 'Thông Báo Thu Hồi Sản Phẩm & Hoàn Tiền Khách Hàng', topic: 'customer-service-complaints' },
    { en: 'Consultant Recommendations & Executive Summary', vi: 'Khuyến Nghị Chuyên Gia Tư Vấn & Tóm Tắt Quản Trị', topic: 'communication-skills' },
    { en: 'B2B Software Licensing & Subscription Renewals', vi: 'Bản Quyền Phần Mềm Doanh Nghiệp & Gia Hạn Gói Dịch Vụ', topic: 'technology-computers' },
    { en: 'Hotel Group Booking Confirmation & Banquet Invoices', vi: 'Xác Nhận Đặt Phòng Đoàn & Hóa Đơn Tiệc Công Ty', topic: 'travel-tourism' },
    { en: 'Freight Forwarding Contracts & Bill of Lading', vi: 'Hợp Đồng Giao Nhận Vận Tải & Vận Đơn Đường Biển', topic: 'transportation' },
    { en: 'Factory Audit Reports & Regulatory Non-Compliance Notices', vi: 'Biên Bản Kiểm Toán Nhà Máy & Cảnh Báo Vi Phạm', topic: 'quality-control-workplace-safety' },
    { en: 'Commercial Banking Loan Agreements & Collateral Terms', vi: 'Hợp Đồng Vay Vốn Ngân Hàng & Tài Sản Đảm Bảo', topic: 'business-finance' },
    { en: 'Retail Expansion Feasibility Studies & Market Analysis', vi: 'Báo Cáo Khả Thi Mở Rộng Bán Lẻ & Phân Tích Thị Trường', topic: 'shopping-retail' },
    { en: 'Catering Proposal & Menu Dietary Special Requests', vi: 'Đề Xuất Tiệc Chiêu Đãi & Yêu Cầu Dinh Dưỡng Đặc Biệt', topic: 'food-restaurants' },
    { en: 'Press Announcement & Shareholder Q&A Minutes', vi: 'Thông Cáo Báo Chí & Biên Bản Hỏi Đáp Với Cổ Đông', topic: 'business-office' },
    { en: 'IT Infrastructure Overhaul & Downtime Notifications', vi: 'Nâng Cấp Hạ Tầng IT & Thông Báo Thời Gian Gián Đoạn', topic: 'technology-computers' },
    { en: 'Trade Expo Floorplan & Exhibitor Guidelines', vi: 'Sơ Đồ Triển Lãm Thương Mại & Quy Định Đơn Vị Tham Gia', topic: 'social-life-activities' },
    { en: 'Health Insurance Policy Coverage & Claim Rejections', vi: 'Hợp Đồng Bảo Hiểm Sức Khỏe & Từ Chối Yêu Cầu Bồi Thường', topic: 'health-medical' },
    { en: 'Environmental Impact Assessment & Public Hearing Memos', vi: 'Đánh Giá Tác Động Môi Trường & Phiên Điều Trần', topic: 'nature-environment' },
    { en: 'Commercial Lease Extension & Escalation Clauses', vi: 'Gia Hạn Hợp Đồng Thuê & Điều Khoản Tăng Giá Thuê', topic: 'housing-real-estate' },
    { en: 'Equipment Purchase Order & Shipping Delay Claims', vi: 'Đơn Đặt Mua Máy Móc & Khiếu Nại Chậm Giao Hàng', topic: 'purchasing-procurement' },
    { en: 'Job Candidate Interview Schedule & Reference Letters', vi: 'Lịch Phỏng Vấn Tuyển Dụng & Thư Giới Thiệu Chuyên Môn', topic: 'hiring-recruitment' },
    { en: 'Customer Satisfaction Analytics & Action Plan Memos', vi: 'Số Liệu Hài Lòng Khách Hàng & Kế Hoạch Cải Thiện', topic: 'customer-service-complaints' },
    { en: 'Corporate Merger Timeline & Employee Transition Guide', vi: 'Lộ Trình Sáp Nhập & Cẩm Nang Chuyển Đổi Cho Nhân Sự', topic: 'corporate-legal-mergers' },
    { en: 'Research Fellowship Applications & Evaluation Rubrics', vi: 'Hồ Sơ Xin Học Bổng Nghiên Cứu & Tiêu Chí Chấm Điểm', topic: 'education-school' },
    { en: 'Annual Dividend Distribution & Tax Withholding Statements', vi: 'Phân Phối Cổ Tức Hằng Năm & Khấu Trừ Thuế', topic: 'business-finance' },
    { en: 'Airline Flight Voucher Terms & Rebooking Conditions', vi: 'Quy Định Voucher Hàng Không & Điều Kiện Đổi Vé', topic: 'travel-tourism' },
    { en: 'Commercial Fleet Maintenance Records & Safety Certificates', vi: 'Hồ Sơ Bảo Trì Đội Xe & Chứng Nhận An Toàn', topic: 'transportation' },
    { en: 'Office Energy Audit Results & Reduction Targets', vi: 'Kết Quả Kiểm Toán Năng Lượng & Mục Tiêu Tiết Kiệm', topic: 'nature-environment' },
    { en: 'Franchise Disclosure Document & Royalty Fee Schedule', vi: 'Bản Công Bố Nhượng Quyền & Biểu Phí Bản Quyền', topic: 'shopping-retail' },
    { en: 'Executive Departure Announcement & Interim Leadership Memo', vi: 'Thông Báo Lãnh Đạo Rời Vị Trí & Ban Điều Hành Tạm Thời', topic: 'business-office' },
  ];

  p7DoubleTopics.forEach((t, idx) => {
    const order = idx + 156;
    units.push({
      name: `Unit ${order}: Part 7 - ${t.en}`,
      name_vi: `Unit ${order}: Part 7 - ${t.vi}`,
      slug: `toeic-650-p7-u${order}`,
      description: `Cross-passage synthesis and multi-document comprehension: ${t.en}`,
      description_vi: `Kỹ năng tổng hợp thông tin chéo giữa hai văn bản Part 7: ${t.vi}`,
      target_band: '650-800',
      exam_part: 'PART_7',
      module_name: 'Part 7: Double Passages & Commercial Correspondence',
      module_name_vi: 'Part 7: Đọc Hiểu Đoạn Kép & Thư Tín Thương Mại',
      unit_order: order,
      topic_slug: t.topic,
      cefr_level: 'B2',
      tags: ['TOEIC', 'BAND_650_800', 'PART_7'],
      tags_vi: ['TOEIC', 'Mục tiêu 650-800', 'Part 7'],
      is_featured: false,
      display_order: order,
    });
  });

  // Part 5-6: Advanced Structural Nuances & Grammar Inversion (Units 191 - 200)
  const p56AdvTopics = [
    { en: 'Inversion in Business English (Negative & Conditional)', vi: 'Đảo Ngữ Trong Tiếng Anh Thương Mại', topic: 'business-office' },
    { en: 'Subjunctive Structures in Corporate Directives', vi: 'Cấu Trúc Giả Định Trong Chỉ Thị Điều Hành', topic: 'business-office' },
    { en: 'Advanced Participle Clauses in Business Reports', vi: 'Mệnh Đề Phân Từ Rút Gọn Trong Báo Cáo', topic: 'communication-skills' },
    { en: 'Nuanced Conjunctions (Inasmuch As, Insofar As)', vi: 'Liên Từ Nâng Cao Ít Gặp Nhưng Hay Bẫy Điểm', topic: 'daily-communication' },
    { en: 'Parallel Structure Traps in Complex Lists', vi: 'Bẫy Cấu Trúc Song Song Trong Liệt Kê Dài', topic: 'communication-skills' },
    { en: 'Double Negatives & Litotes in Formal Letters', vi: 'Phủ Định Kép Trong Văn Thư Ngoại Giao', topic: 'communication-skills' },
    { en: 'Relative Pronoun Omissions in B2B Contracts', vi: 'Lược Bỏ Đại Từ Quan Hệ Trong Hợp Đồng', topic: 'contract-terms' },
    { en: 'Advanced Cleft Sentences for Emphasis', vi: 'Câu Chẻ Nhấn Mạnh Trong Thông Điệp Giám Đốc', topic: 'communication-skills' },
    { en: 'Nuanced Modals of Deduction (Must Have, Cannot Have)', vi: 'Động Từ Khuyết Thiếu Suy Đoán Logic', topic: 'daily-communication' },
    { en: 'High-Precision Business Collocations Final Review', vi: 'Tổng Ôn Cụm Từ Độ Chính Xác Tuyệt Đối Part 5-6', topic: 'business-office' },
  ];

  p56AdvTopics.forEach((t, idx) => {
    const order = idx + 191;
    units.push({
      name: `Unit ${order}: Part 5-6 - ${t.en}`,
      name_vi: `Unit ${order}: Part 5-6 - ${t.vi}`,
      slug: `toeic-650-p56-u${order}`,
      description: `Advanced structural nuances, inversion, and complex syntax: ${t.en}`,
      description_vi: `Cú pháp nâng cao, đảo ngữ và ngữ pháp phức tạp Part 5-6: ${t.vi}`,
      target_band: '650-800',
      exam_part: 'PART_5_6',
      module_name: 'Part 5-6: Advanced Structural Nuances & Precision',
      module_name_vi: 'Part 5-6: Ngữ Pháp Cấu Trúc Phức Tạp & Độ Chuẩn Xác',
      unit_order: order,
      topic_slug: t.topic,
      cefr_level: 'B2',
      tags: ['TOEIC', 'BAND_650_800', 'PART_5_6'],
      tags_vi: ['TOEIC', 'Mục tiêu 650-800', 'Part 5-6'],
      is_featured: false,
      display_order: order,
    });
  });

  // =========================================================================
  // 4. BAND 800 - 990: MASTERY (50 Units = 1.000 từ)
  // =========================================================================

  // Part 7 Traps: ETS Multi-Level Paraphrasing Mastery (Units 201 - 225)
  const p7TrapsTopics = [
    { en: 'Action & Modification Paraphrasing Equivalents', vi: 'Cặp Từ Đồng Nghĩa Hành Động & Điều Chỉnh Tinh Vi', topic: 'communication-skills' },
    { en: 'Prerequisite & Compulsory Condition Equivalents', vi: 'Cặp Từ Điều Kiện Tiên Quyết & Bắt Buộc', topic: 'contract-terms' },
    { en: 'Evaluative Nuances & Attitude Traps', vi: 'Sắc Thái Đánh Giá, Thái Độ Ngần Ngại & Bất Đồng', topic: 'emotions-feelings-personality' },
    { en: 'Postponement, Deferral & Rescheduling Synonyms', vi: 'Từ Đồng Nghĩa Trì Hoãn, Tạm Dừng & Dời Lịch', topic: 'time-dates-daily-routines' },
    { en: 'Feasibility, Viability & Pragmatic Solutions', vi: 'Tính Khả Thi, Hiệu Quả Thực Tế & Giải Pháp', topic: 'communication-skills' },
    { en: 'Stringency, Rigor & Compliance Nuances', vi: 'Tiêu Chuẩn Khắt Khe, Nghiêm Ngặt & Kỷ Luật', topic: 'quality-control-workplace-safety' },
    { en: 'Negligibility, Insignificance & Minor Discrepancies', vi: 'Mức Độ Không Đáng Kể & Sai Lệch Nhỏ', topic: 'business-finance' },
    { en: 'Unanimity, Consensus & Harmonious Concurrence', vi: 'Sự Nhất Trí Hoàn Toàn & Đồng Thuận Tuyệt Đối', topic: 'communication-skills' },
    { en: 'Adversity, Detriment & Unfavorable Outcomes', vi: 'Tình Huống Bất Lợi & Kết Quả Tiêu Cực', topic: 'everyday-problems-situations' },
    { en: 'Sporadic, Intermittent & Periodic Occurrences', vi: 'Hiện Tượng Gián Đoạn, Rời Rạc & Định Kỳ', topic: 'time-dates-daily-routines' },
    { en: 'Surplus, Abundance & Redundant Assets', vi: 'Dư Thừa Nguồn Lực & Tài Sản Nhàn Rỗi', topic: 'business-finance' },
    { en: 'Scarcity, Deficit & Critical Depletion', vi: 'Sự Khan Hiếm, Thâm Hụt & Cạn Kiệt Nguồn Cung', topic: 'purchasing-procurement' },
    { en: 'Substitutes, Surrogates & Alternative Options', vi: 'Phương Án Thay Thế & Đại Diện Ủy Quyền', topic: 'communication-skills' },
    { en: 'Enhancement, Amplification & Bolstering Growth', vi: 'Tăng Cường, Củng Cố & Thúc Đẩy Tăng Trưởng', topic: 'marketing-advertising' },
    { en: 'Curtailment, Diminution & Resource Shrinkage', vi: 'Cắt Giảm Chi Phí & Tinh Gọn Quy Mô', topic: 'business-finance' },
    { en: 'Pivotal, Paramount & Crucial Milestones', vi: 'Tầm Quan Trọng Then Chốt & Mốc Lịch Sử', topic: 'business-office' },
    { en: 'Ambiguity, Vagueness & Equivocal Statements', vi: 'Diễn Đạt Mơ Hồ, Không Rõ Ràng & Bẫy Đọc', topic: 'communication-skills' },
    { en: 'Explicit, Unambiguous & Lucid Directives', vi: 'Chỉ Thị Rõ Ràng, Minh Bạch & Chuẩn Xác', topic: 'communication-skills' },
    { en: 'Skepticism, Cynicism & Dubious Prospects', vi: 'Sự Hoài Nghi & Triển Vọng Chưa Rõ Ràng', topic: 'emotions-feelings-personality' },
    { en: 'Optimism, Buoyancy & Bullish Forecasts', vi: 'Sự Lạc Quan & Dự Báo Tăng Trưởng Khởi Sắc', topic: 'business-finance' },
    { en: 'Innovation, Ingenuity & Pioneering Ventures', vi: 'Sự Đổi Mới Sáng Tạo & Đột Phá Tiên Phong', topic: 'technology-computers' },
    { en: 'Obsolescence, Archaisms & Outdated Systems', vi: 'Sự Lỗi Thời, Lạc Hậu & Hệ Thống Cần Thay', topic: 'technology-computers' },
    { en: 'Reciprocity, Mutuality & Bilateral Agreements', vi: 'Nguyên Tắc Hỗ Huynh & Hợp Tác Song Phương', topic: 'contract-terms' },
    { en: 'Contingency, Fortuity & Unforeseen Events', vi: 'Tình Huống Ngẫu Nhiên & Biến Cố Bất Khả Kháng', topic: 'everyday-problems-situations' },
    { en: 'Exemplary, Flawless & Benchmark Standards', vi: 'Chuẩn Mực Kiểu Mẫu & Không Tì Vết', topic: 'quality-control-workplace-safety' },
  ];

  p7TrapsTopics.forEach((t, idx) => {
    const order = idx + 201;
    units.push({
      name: `Unit ${order}: Part 7 Traps - ${t.en}`,
      name_vi: `Unit ${order}: Bẫy Part 7 - ${t.vi}`,
      slug: `toeic-800-p7-u${order}`,
      description: `Nuanced synonym pairs and multi-level paraphrasing equivalents for ETS 900+ score: ${t.en}`,
      description_vi: `Cặp từ đồng nghĩa tinh tế và kỹ thuật bẫy Paraphrase đa tầng ETS: ${t.vi}`,
      target_band: '800-990',
      exam_part: 'PART_7',
      module_name: 'Part 7 Traps: ETS Multi-Level Paraphrasing',
      module_name_vi: 'Bẫy Part 7: Kỹ Thuật Paraphrase Đa Tầng ETS',
      unit_order: order,
      topic_slug: t.topic,
      cefr_level: 'C1',
      tags: ['TOEIC', 'BAND_800_990', 'PART_7', 'PARAPHRASING'],
      tags_vi: ['TOEIC', 'Mục tiêu 800-990', 'Part 7', 'Bẫy Paraphrase'],
      is_featured: order === 201,
      display_order: order,
    });
  });

  // Part 7 Triple & Legal M&A Jargon (Units 226 - 250)
  const p7TripleTopics = [
    { en: 'Indemnity, Liability & Commercial Arbitration', vi: 'Bồi Thường Pháp Lý, Tranh Chấp & Trọng Tài', topic: 'corporate-legal-mergers' },
    { en: 'M&A Takeovers, Liquidation & Contingency Planning', vi: 'Sáp Nhập M&A, Giải Thể & Dự Phòng Rủi Ro', topic: 'corporate-legal-mergers' },
    { en: 'Patent Infringement & Intellectual Property Litigations', vi: 'Vi Phạm Bằng Sáng Chế & Tranh Tụng Sở Hữu Trí Tuệ', topic: 'corporate-legal-mergers' },
    { en: 'Antitrust Regulations & Monopoly Investigations', vi: 'Luật Chống Độc Quyền & Điều Tra Thao Túng Thị Trường', topic: 'corporate-legal-mergers' },
    { en: 'Hostile Takeovers & Poison Pill Defenses', vi: 'Thương Vụ Thâu Tóm Thù Địch & Chiến Lược Phòng Thủ', topic: 'corporate-legal-mergers' },
    { en: 'Corporate Bankruptcy, Receivership & Debt Restructuring', vi: 'Phá Sản Doanh Nghiệp, Quản Tài Viên & Tái Cơ Cấu Nợ', topic: 'business-finance' },
    { en: 'Divestiture of Non-Core Assets & Spinoffs', vi: 'Thoái Vốn Tài Sản Phụ & Tách Công Ty Con', topic: 'corporate-legal-mergers' },
    { en: 'Fiduciary Duty, Embezzlement & Corporate Fraud', vi: 'Nghĩa Vụ Cẩn Trọng, Tham Ô & Gian Lận Doanh Nghiệp', topic: 'corporate-legal-mergers' },
    { en: 'Shareholder Derivative Lawsuits & Proxy Battles', vi: 'Kiện Tụng Đại Diện Cổ Đông & Tranh Chấp Quyền Bầu Cử', topic: 'corporate-legal-mergers' },
    { en: 'Confidentiality Agreements (NDA) & Trade Secrets', vi: 'Thỏa Thuận Bảo Mật Thông Tin & Bí Mật Kinh Doanh', topic: 'contract-terms' },
    { en: 'Severance Packages, Golden Parachutes & Executive Compensation', vi: 'Gói Trợ Cấp Thôi Việc & Đãi Ngộ Lãnh Đạo Cấp Cao', topic: 'hiring-recruitment' },
    { en: 'Cross-Border Sanctions & International Trade Embargos', vi: 'Lệnh Trừng Phạt Thương Mại & Cấm Vận Quốc Tế', topic: 'transportation' },
    { en: 'Venture Capital Term Sheets & Dilution Clauses', vi: 'Điều Khoản Đầu Tư Mạo Hiểm & Chống Pha Loãng Cổ Phần', topic: 'business-finance' },
    { en: 'Sovereign Debt Default & Macroeconomic Bailouts', vi: 'Vỡ Nợ Trái Phiếu Chính Phủ & Gói Cứu Trợ Tài Chính', topic: 'business-finance' },
    { en: 'Securities & Exchange Regulatory Compliance Audits', vi: 'Kiểm Toán Tuân Thủ Ủy Ban Chứng Khoán', topic: 'business-finance' },
    { en: 'Environmental Liability & Superfund Cleanups', vi: 'Trách Nhiệm Pháp Lý Về Ô Nhiễm & Xử Lý Sự Cố', topic: 'nature-environment' },
    { en: 'Corporate Bylaws & Quorum Voting Thresholds', vi: 'Điều Lệ Doanh Nghiệp & Ngưỡng Phiếu Đại Hội Cổ Đông', topic: 'business-office' },
    { en: 'Product Liability Class-Action Lawsuits', vi: 'Vụ Kiện Tập Thể Về Lỗi Sản Phẩm Tiêu Dùng', topic: 'customer-service-complaints' },
    { en: 'Executive Jargon & Diplomatic Business Nuances I', vi: 'Biệt Ngữ Điều Hành & Văn Phong Ngoại Giao I', topic: 'business-office' },
    { en: 'Executive Jargon & Diplomatic Business Nuances II', vi: 'Biệt Ngữ Điều Hành & Văn Phong Ngoại Giao II', topic: 'business-office' },
    { en: 'Elite Corporate Buzzwords (Leverage, Paradigm, Synergy)', vi: 'Thuật Ngữ Doanh Nghiệp Tinh Hoa (Leverage, Synergy)', topic: 'business-office' },
    { en: 'Diplomatic Tact & Subdued Executive Understatements', vi: 'Nghệ Thuật Ngoại Giao & Nói Giảm Nói Tránh Lãnh Đạo', topic: 'communication-skills' },
    { en: 'High-Stakes Bilateral Summit Negotiations', vi: 'Đàm Phán Thượng Đỉnh Song Phương Căng Thẳng', topic: 'communication-skills' },
    { en: 'Executive Crisis Communication & Public Apologies', vi: 'Phát Ngôn Khủng Hoảng Cấp Cao & Xin Lỗi Công Chúng', topic: 'daily-communication' },
    { en: 'TOEIC 990 Grand Master Vocabulary Final Assessment', vi: 'Tổng Ôn Toàn Bộ Từ Vựng Đỉnh Cao Chinh Phục 990 Điểm', topic: 'business-office' },
  ];

  p7TripleTopics.forEach((t, idx) => {
    const order = idx + 226;
    units.push({
      name: `Unit ${order}: Part 7 Triple - ${t.en}`,
      name_vi: `Unit ${order}: Part 7 Đoạn Ba - ${t.vi}`,
      slug: `toeic-800-p7-u${order}`,
      description: `Triple passages, M&A legal jargon, and elite executive terminology: ${t.en}`,
      description_vi: `Đọc hiểu đoạn ba, pháp lý M&A và biệt ngữ giới điều hành cấp cao: ${t.vi}`,
      target_band: '800-990',
      exam_part: 'PART_7',
      module_name: 'Part 7 Triple: Corporate Legal, M&A & Executive Jargon',
      module_name_vi: 'Part 7 Đoạn Ba: Pháp Lý, M&A & Biệt Ngữ Cấp Cao',
      unit_order: order,
      topic_slug: t.topic,
      cefr_level: 'C1',
      tags: ['TOEIC', 'BAND_800_990', 'PART_7', 'TRIPLE_PASSAGE'],
      tags_vi: ['TOEIC', 'Mục tiêu 800-990', 'Part 7', 'Đoạn ba'],
      is_featured: order === 250,
      display_order: order,
    });
  });

  return units;
}

export async function seedToeicFlashcardDecks(
  vocabUri: string,
  logger: { log: (msg: string) => void },
): Promise<void> {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
  const conn = await mongoose.createConnection(vocabUri).asPromise();
  const topicsCollection = conn.collection('topics');
  const decksCollection = conn.collection('flashcard_decks');

  logger.log('🔄 [ToeicDecksSeed] Bắt đầu nạp 250 Units TOEIC Flashcard Decks...');

  // Cache topics
  const topics = await topicsCollection.find({ status: 'ACTIVE', isDeleted: false }).toArray();
  const topicMap = new Map<string, mongoose.Types.ObjectId>();
  for (const t of topics) {
    if (t.slug) {
      topicMap.set(t.slug, t._id as mongoose.Types.ObjectId);
    }
  }

  const allUnits = generate250ToeicUnits();
  logger.log(`[ToeicDecksSeed] Đã tạo sinh danh mục ${allUnits.length} Units theo chuẩn ETS TOEIC.`);

  let createdCount = 0;
  let updatedCount = 0;

  for (const deckData of allUnits) {
    try {
      const topicId = topicMap.get(deckData.topic_slug);

      const existing = await decksCollection.findOne({
        $or: [
          { 'settings.slug': deckData.slug },
          { name: deckData.name, creator_type: 'SYSTEM' },
        ],
      });

      const deckPayload = {
        name: deckData.name,
        name_vi: deckData.name_vi,
        description: deckData.description,
        description_vi: deckData.description_vi,
        creator_id: null,
        creator_type: 'SYSTEM',
        topic_id: topicId ? topicId : null,
        cefr_level: deckData.cefr_level,
        tags: deckData.tags,
        tags_vi: deckData.tags_vi,
        settings: {
          slug: deckData.slug,
          exam_track: 'TOEIC',
          target_band: deckData.target_band,
          exam_part: deckData.exam_part,
          module_name: deckData.module_name,
          module_name_vi: deckData.module_name_vi,
          unit_order: deckData.unit_order,
          display_order: deckData.display_order,
        },
        visibility: 'PUBLIC',
        is_featured: deckData.is_featured,
        is_premium: false,
        rating_average: 5.0,
        rating_count: 0,
        isDeleted: false,
      };

      if (existing) {
        await decksCollection.updateOne(
          { _id: existing._id },
          {
            $set: {
              ...deckPayload,
              updated_at: new Date(),
            },
          },
        );
        updatedCount++;
      } else {
        await decksCollection.insertOne({
          ...deckPayload,
          card_count: 0,
          total_studied: 0,
          total_users: 0,
          avg_mastery_percent: 0,
          save_count: 0,
          created_at: new Date(),
          updated_at: new Date(),
        });
        createdCount++;
      }
    } catch (err) {
      logger.log(`❌ [ToeicDecksSeed] Lỗi khi xử lý Unit ${deckData.name}: ${err}`);
    }
  }

  await conn.close();
  logger.log(`✅ [ToeicDecksSeed] Hoàn tất nạp 250 Units! (Tạo mới: ${createdCount}, Cập nhật: ${updatedCount})`);
}
