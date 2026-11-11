/**
 * @file practice-contexts.seed.ts
 * @description Seed data cho Practice Context taxonomy
 *
 * Cấu trúc:
 *
 * Level 0: Context tổng quát
 *   └── Level 1: Context cụ thể
 *       └── Level 2: Context chi tiết
 *
 * Tổng:
 * - 30 Level 0
 * - 90 Level 1
 * - 270 Level 2
 * - 390 contexts
 *
 * Taxonomy được thiết kế để dùng chung cho:
 * READING / LISTENING / SPEAKING / WRITING / GRAMMAR
 */


export interface ContextSeed {
  name: string;
  name_en: string;
  name_vi: string;
  code: string;
  description?: string;
  description_vi?: string;
  level: number;
  sort_order: number;
  is_selectable: boolean;
  status: string;
  domains?: string[];
  parent_id?: string;
  path?: string[];
  path_string?: string;
}

const ALL_PRACTICE_DOMAINS = ['READING', 'LISTENING', 'SPEAKING', 'WRITING', 'GRAMMAR'];

interface ContextDefinition {
  code: string;
  name: string;
  name_vi: string;
  description: string;
  description_vi: string;
  children: Array<{
    code: string;
    name: string;
    name_vi: string;
    children: Array<{
      code: string;
      name: string;
      name_vi: string;
    }>;
  }>;
}

export const CONTEXT_TAXONOMY: ContextDefinition[] = [
  // 01. TRANSPORTATION
  {
    code: 'TRANSPORTATION',
    name: 'Transportation',
    name_vi: 'Giao thông & di chuyển',
    description: 'Places and situations related to transportation and travel.',
    description_vi: 'Địa điểm và tình huống liên quan đến giao thông và di chuyển.',
    children: [
      {
        code: 'PUBLIC_TRANSIT',
        name: 'Public Transit',
        name_vi: 'Phương tiện công cộng',
        children: [
          { code: 'BUS_STOP', name: 'Bus Stop', name_vi: 'Trạm xe buýt' },
          { code: 'TRAIN_STATION', name: 'Train Station', name_vi: 'Nhà ga tàu' },
          { code: 'SUBWAY_STATION', name: 'Subway Station', name_vi: 'Ga tàu điện ngầm' },
        ],
      },
      {
        code: 'ROAD_TRAVEL',
        name: 'Road Travel',
        name_vi: 'Di chuyển đường bộ',
        children: [
          { code: 'CITY_STREET', name: 'City Street', name_vi: 'Đường phố' },
          { code: 'HIGHWAY', name: 'Highway', name_vi: 'Đường cao tốc' },
          { code: 'INTERSECTION', name: 'Intersection', name_vi: 'Ngã tư' },
        ],
      },
      {
        code: 'VEHICLE_SERVICES',
        name: 'Vehicle Services',
        name_vi: 'Dịch vụ phương tiện',
        children: [
          { code: 'GAS_STATION', name: 'Gas Station', name_vi: 'Trạm xăng' },
          { code: 'CAR_RENTAL', name: 'Car Rental', name_vi: 'Thuê xe' },
          { code: 'AUTO_REPAIR', name: 'Auto Repair Shop', name_vi: 'Tiệm sửa xe' },
        ],
      },
    ],
  },

  // 02. WORKPLACE
  {
    code: 'WORKPLACE',
    name: 'Workplace',
    name_vi: 'Nơi làm việc',
    description: 'Office and professional work environments.',
    description_vi: 'Môi trường văn phòng và làm việc chuyên nghiệp.',
    children: [
      {
        code: 'OFFICE',
        name: 'Office',
        name_vi: 'Văn phòng',
        children: [
          { code: 'OFFICE_DESK', name: 'Office Desk', name_vi: 'Bàn làm việc' },
          { code: 'CUBICLE', name: 'Cubicle', name_vi: 'Khu vực bàn làm việc riêng' },
          { code: 'RECEPTION_AREA', name: 'Reception Area', name_vi: 'Khu vực lễ tân' },
        ],
      },
      {
        code: 'WORK_MEETING_AREA',
        name: 'Meeting Area',
        name_vi: 'Khu vực họp',
        children: [
          { code: 'CONFERENCE_ROOM', name: 'Conference Room', name_vi: 'Phòng hội nghị' },
          { code: 'MEETING_ROOM', name: 'Meeting Room', name_vi: 'Phòng họp' },
          { code: 'TRAINING_ROOM', name: 'Training Room', name_vi: 'Phòng đào tạo' },
        ],
      },
      {
        code: 'WORK_FACILITIES',
        name: 'Work Facilities',
        name_vi: 'Khu vực tiện ích nơi làm việc',
        children: [
          { code: 'BREAK_ROOM', name: 'Break Room', name_vi: 'Phòng nghỉ' },
          { code: 'COPY_ROOM', name: 'Copy Room', name_vi: 'Phòng photocopy' },
          { code: 'OFFICE_LOBBY', name: 'Office Lobby', name_vi: 'Sảnh văn phòng' },
        ],
      },
    ],
  },

  // 03. RESTAURANT & DINING
  {
    code: 'RESTAURANT_DINING',
    name: 'Restaurant & Dining',
    name_vi: 'Nhà hàng & ăn uống',
    description: 'Restaurants, cafes, food service and dining situations.',
    description_vi: 'Nhà hàng, quán cà phê, dịch vụ ăn uống và khu vực dùng bữa.',
    children: [
      {
        code: 'RESTAURANT',
        name: 'Restaurant',
        name_vi: 'Nhà hàng',
        children: [
          { code: 'DINING_AREA', name: 'Dining Area', name_vi: 'Khu vực ăn uống' },
          { code: 'RESTAURANT_COUNTER', name: 'Restaurant Counter', name_vi: 'Quầy nhà hàng' },
          { code: 'RESTAURANT_KITCHEN', name: 'Restaurant Kitchen', name_vi: 'Bếp nhà hàng' },
        ],
      },
      {
        code: 'CAFE',
        name: 'Cafe',
        name_vi: 'Quán cà phê',
        children: [
          { code: 'COFFEE_COUNTER', name: 'Coffee Counter', name_vi: 'Quầy cà phê' },
          { code: 'CAFE_SEATING_AREA', name: 'Cafe Seating Area', name_vi: 'Khu vực ngồi' },
          { code: 'TAKEAWAY_COUNTER', name: 'Takeaway Counter', name_vi: 'Quầy mang đi' },
        ],
      },
      {
        code: 'FOOD_SERVICE',
        name: 'Food Service',
        name_vi: 'Dịch vụ ăn uống',
        children: [
          { code: 'BUFFET_AREA', name: 'Buffet Area', name_vi: 'Khu vực buffet' },
          { code: 'BAKERY', name: 'Bakery', name_vi: 'Tiệm bánh' },
          { code: 'FOOD_COURT', name: 'Food Court', name_vi: 'Khu ăn uống' },
        ],
      },
    ],
  },

  // 04. SHOPPING & RETAIL
  {
    code: 'SHOPPING_RETAIL',
    name: 'Shopping & Retail',
    name_vi: 'Mua sắm & bán lẻ',
    description: 'Retail stores, shopping areas and purchasing situations.',
    description_vi: 'Cửa hàng bán lẻ, khu mua sắm và tình huống mua hàng.',
    children: [
      {
        code: 'GENERAL_STORE',
        name: 'General Store',
        name_vi: 'Cửa hàng',
        children: [
          { code: 'CHECKOUT_COUNTER', name: 'Checkout Counter', name_vi: 'Quầy thanh toán' },
          { code: 'STORE_AISLE', name: 'Store Aisle', name_vi: 'Lối đi trong cửa hàng' },
          { code: 'DISPLAY_AREA', name: 'Display Area', name_vi: 'Khu trưng bày' },
        ],
      },
      {
        code: 'SHOPPING_MALL',
        name: 'Shopping Mall',
        name_vi: 'Trung tâm mua sắm',
        children: [
          { code: 'MALL_ENTRANCE', name: 'Mall Entrance', name_vi: 'Lối vào trung tâm' },
          { code: 'DEPARTMENT_STORE', name: 'Department Store', name_vi: 'Cửa hàng bách hóa' },
          { code: 'FOOD_MALL_AREA', name: 'Mall Food Area', name_vi: 'Khu ăn uống trong trung tâm' },
        ],
      },
      {
        code: 'SPECIALTY_SHOP',
        name: 'Specialty Shop',
        name_vi: 'Cửa hàng chuyên dụng',
        children: [
          { code: 'CLOTHING_STORE', name: 'Clothing Store', name_vi: 'Cửa hàng quần áo' },
          { code: 'ELECTRONICS_STORE', name: 'Electronics Store', name_vi: 'Cửa hàng điện tử' },
          { code: 'GROCERY_STORE', name: 'Grocery Store', name_vi: 'Cửa hàng tạp hóa' },
        ],
      },
    ],
  },

  // 05. AIRPORT
  {
    code: 'AIRPORT',
    name: 'Airport',
    name_vi: 'Sân bay',
    description: 'Airport facilities and air travel situations.',
    description_vi: 'Khu vực sân bay và các tình huống di chuyển bằng máy bay.',
    children: [
      {
        code: 'AIRPORT_TERMINAL',
        name: 'Airport Terminal',
        name_vi: 'Nhà ga sân bay',
        children: [
          { code: 'CHECK_IN_COUNTER', name: 'Check-in Counter', name_vi: 'Quầy làm thủ tục' },
          { code: 'DEPARTURE_HALL', name: 'Departure Hall', name_vi: 'Sảnh khởi hành' },
          { code: 'ARRIVAL_HALL', name: 'Arrival Hall', name_vi: 'Sảnh đến' },
        ],
      },
      {
        code: 'AIRPORT_SECURITY',
        name: 'Airport Security',
        name_vi: 'Khu kiểm tra an ninh',
        children: [
          { code: 'SECURITY_CHECKPOINT', name: 'Security Checkpoint', name_vi: 'Điểm kiểm tra an ninh' },
          { code: 'LUGGAGE_SCREENING', name: 'Luggage Screening', name_vi: 'Kiểm tra hành lý' },
          { code: 'CUSTOMS_AREA', name: 'Customs Area', name_vi: 'Khu hải quan' },
        ],
      },
      {
        code: 'AIRPORT_GATE',
        name: 'Airport Gate',
        name_vi: 'Cửa lên máy bay',
        children: [
          { code: 'BOARDING_GATE', name: 'Boarding Gate', name_vi: 'Cửa lên máy bay' },
          { code: 'WAITING_AREA', name: 'Waiting Area', name_vi: 'Khu vực chờ' },
          { code: 'BAGGAGE_CLAIM', name: 'Baggage Claim', name_vi: 'Khu nhận hành lý' },
        ],
      },
    ],
  },

  // 06. HOTEL & LODGING
  {
    code: 'HOTEL_LODGING',
    name: 'Hotel & Lodging',
    name_vi: 'Khách sạn & lưu trú',
    description: 'Hotels, accommodation and guest services.',
    description_vi: 'Khách sạn, nơi lưu trú và các dịch vụ dành cho khách.',
    children: [
      {
        code: 'HOTEL_LOBBY',
        name: 'Hotel Lobby',
        name_vi: 'Sảnh khách sạn',
        children: [
          { code: 'HOTEL_RECEPTION', name: 'Hotel Reception', name_vi: 'Quầy lễ tân' },
          { code: 'HOTEL_LOUNGE', name: 'Hotel Lounge', name_vi: 'Phòng khách sạn' },
          { code: 'HOTEL_ELEVATOR_AREA', name: 'Elevator Area', name_vi: 'Khu vực thang máy' },
        ],
      },
      {
        code: 'HOTEL_ROOM',
        name: 'Hotel Room',
        name_vi: 'Phòng khách sạn',
        children: [
          { code: 'GUEST_BEDROOM', name: 'Guest Bedroom', name_vi: 'Phòng ngủ khách' },
          { code: 'HOTEL_BATHROOM', name: 'Hotel Bathroom', name_vi: 'Phòng tắm khách sạn' },
          { code: 'HOTEL_BALCONY', name: 'Hotel Balcony', name_vi: 'Ban công khách sạn' },
        ],
      },
      {
        code: 'HOTEL_SERVICES',
        name: 'Hotel Services',
        name_vi: 'Dịch vụ khách sạn',
        children: [
          { code: 'HOUSEKEEPING', name: 'Housekeeping', name_vi: 'Bộ phận dọn phòng' },
          { code: 'ROOM_SERVICE', name: 'Room Service', name_vi: 'Dịch vụ phòng' },
          { code: 'HOTEL_CONCIERGE', name: 'Concierge', name_vi: 'Quầy hỗ trợ khách' },
        ],
      },
    ],
  },

  // 07. BANKING & FINANCE
  {
    code: 'BANKING_FINANCE',
    name: 'Banking & Finance',
    name_vi: 'Ngân hàng & tài chính',
    description: 'Banks, financial services and payment situations.',
    description_vi: 'Ngân hàng, dịch vụ tài chính và các tình huống thanh toán.',
    children: [
      {
        code: 'BANK_BRANCH',
        name: 'Bank Branch',
        name_vi: 'Chi nhánh ngân hàng',
        children: [
          { code: 'BANK_TELLER', name: 'Bank Teller', name_vi: 'Quầy giao dịch' },
          { code: 'BANK_LOBBY', name: 'Bank Lobby', name_vi: 'Sảnh ngân hàng' },
          { code: 'BANK_OFFICE', name: 'Bank Office', name_vi: 'Phòng giao dịch ngân hàng' },
        ],
      },
      {
        code: 'ATM_SERVICES',
        name: 'ATM Services',
        name_vi: 'Dịch vụ ATM',
        children: [
          { code: 'ATM_MACHINE', name: 'ATM Machine', name_vi: 'Máy ATM' },
          { code: 'ATM_AREA', name: 'ATM Area', name_vi: 'Khu vực ATM' },
          { code: 'BANK_CARD_SERVICE', name: 'Bank Card Service', name_vi: 'Dịch vụ thẻ ngân hàng' },
        ],
      },
      {
        code: 'FINANCIAL_SERVICE',
        name: 'Financial Services',
        name_vi: 'Dịch vụ tài chính',
        children: [
          { code: 'CURRENCY_EXCHANGE', name: 'Currency Exchange', name_vi: 'Đổi ngoại tệ' },
          { code: 'INSURANCE_OFFICE', name: 'Insurance Office', name_vi: 'Văn phòng bảo hiểm' },
          { code: 'FINANCIAL_ADVISORY', name: 'Financial Advisory', name_vi: 'Tư vấn tài chính' },
        ],
      },
    ],
  },

  // 08. POSTAL SERVICES
  {
    code: 'POSTAL_SERVICES',
    name: 'Postal & Delivery Services',
    name_vi: 'Bưu điện & chuyển phát',
    description: 'Postal offices, parcels and delivery services.',
    description_vi: 'Bưu điện, bưu kiện và dịch vụ giao nhận.',
    children: [
      {
        code: 'POST_OFFICE',
        name: 'Post Office',
        name_vi: 'Bưu điện',
        children: [
          { code: 'POSTAL_COUNTER', name: 'Postal Counter', name_vi: 'Quầy bưu điện' },
          { code: 'POSTAL_LOBBY', name: 'Postal Lobby', name_vi: 'Sảnh bưu điện' },
          { code: 'POSTAL_BOX_AREA', name: 'Mailbox Area', name_vi: 'Khu hộp thư' },
        ],
      },
      {
        code: 'PACKAGE_DELIVERY',
        name: 'Package Delivery',
        name_vi: 'Giao bưu kiện',
        children: [
          { code: 'DELIVERY_COUNTER', name: 'Delivery Counter', name_vi: 'Quầy giao nhận' },
          { code: 'PARCEL_PICKUP', name: 'Parcel Pickup', name_vi: 'Nhận bưu kiện' },
          { code: 'DELIVERY_VAN', name: 'Delivery Van', name_vi: 'Xe giao hàng' },
        ],
      },
      {
        code: 'SHIPPING_SERVICE',
        name: 'Shipping Service',
        name_vi: 'Dịch vụ vận chuyển',
        children: [
          { code: 'SHIPPING_COUNTER', name: 'Shipping Counter', name_vi: 'Quầy vận chuyển' },
          { code: 'PACKAGE_SORTING', name: 'Package Sorting', name_vi: 'Phân loại bưu kiện' },
          { code: 'EXPRESS_DELIVERY', name: 'Express Delivery', name_vi: 'Chuyển phát nhanh' },
        ],
      },
    ],
  },

  // 09. EDUCATION
  {
    code: 'EDUCATION',
    name: 'Education',
    name_vi: 'Giáo dục',
    description: 'Schools, classrooms and learning environments.',
    description_vi: 'Trường học, lớp học và môi trường học tập.',
    children: [
      {
        code: 'CLASSROOM',
        name: 'Classroom',
        name_vi: 'Lớp học',
        children: [
          { code: 'STUDENT_DESK', name: 'Student Desk', name_vi: 'Bàn học sinh' },
          { code: 'TEACHERS_DESK', name: "Teacher's Desk", name_vi: 'Bàn giáo viên' },
          { code: 'CLASSROOM_BOARD', name: 'Classroom Board', name_vi: 'Bảng lớp học' },
        ],
      },
      {
        code: 'CAMPUS',
        name: 'Campus',
        name_vi: 'Khuôn viên trường',
        children: [
          { code: 'SCHOOL_HALLWAY', name: 'School Hallway', name_vi: 'Hành lang trường' },
          { code: 'SCHOOL_COURTYARD', name: 'School Courtyard', name_vi: 'Sân trường' },
          { code: 'SCHOOL_ENTRANCE', name: 'School Entrance', name_vi: 'Cổng trường' },
        ],
      },
      {
        code: 'LEARNING_FACILITY',
        name: 'Learning Facility',
        name_vi: 'Cơ sở học tập',
        children: [
          { code: 'LIBRARY', name: 'Library', name_vi: 'Thư viện' },
          { code: 'COMPUTER_LAB', name: 'Computer Lab', name_vi: 'Phòng máy tính' },
          { code: 'SCIENCE_LAB', name: 'Science Lab', name_vi: 'Phòng thí nghiệm' },
        ],
      },
    ],
  },

  // 10. HEALTHCARE
  {
    code: 'HEALTHCARE',
    name: 'Healthcare',
    name_vi: 'Y tế & chăm sóc sức khỏe',
    description: 'Hospitals, clinics, pharmacies and healthcare services.',
    description_vi: 'Bệnh viện, phòng khám, nhà thuốc và dịch vụ chăm sóc sức khỏe.',
    children: [
      {
        code: 'HOSPITAL',
        name: 'Hospital',
        name_vi: 'Bệnh viện',
        children: [
          { code: 'HOSPITAL_RECEPTION', name: 'Hospital Reception', name_vi: 'Quầy tiếp nhận bệnh viện' },
          { code: 'HOSPITAL_ROOM', name: 'Hospital Room', name_vi: 'Phòng bệnh' },
          { code: 'HOSPITAL_WAITING_AREA', name: 'Hospital Waiting Area', name_vi: 'Khu vực chờ bệnh viện' },
        ],
      },
      {
        code: 'CLINIC',
        name: 'Clinic',
        name_vi: 'Phòng khám',
        children: [
          { code: 'DOCTORS_OFFICE', name: "Doctor's Office", name_vi: 'Phòng khám bác sĩ' },
          { code: 'EXAMINATION_ROOM', name: 'Examination Room', name_vi: 'Phòng khám bệnh' },
          { code: 'CLINIC_RECEPTION', name: 'Clinic Reception', name_vi: 'Quầy tiếp nhận phòng khám' },
        ],
      },
      {
        code: 'PHARMACY',
        name: 'Pharmacy',
        name_vi: 'Nhà thuốc',
        children: [
          { code: 'PHARMACY_COUNTER', name: 'Pharmacy Counter', name_vi: 'Quầy thuốc' },
          { code: 'MEDICINE_SHELF', name: 'Medicine Shelf', name_vi: 'Kệ thuốc' },
          { code: 'PHARMACY_WAITING_AREA', name: 'Pharmacy Waiting Area', name_vi: 'Khu vực chờ nhà thuốc' },
        ],
      },
    ],
  },

  // 11. HOME
  {
    code: 'HOME',
    name: 'Home',
    name_vi: 'Nhà ở',
    description: 'Common household environments and daily activities.',
    description_vi: 'Không gian trong nhà và các hoạt động sinh hoạt hằng ngày.',
    children: [
      {
        code: 'LIVING_ROOM',
        name: 'Living Room',
        name_vi: 'Phòng khách',
        children: [
          { code: 'SOFA_AREA', name: 'Sofa Area', name_vi: 'Khu vực ghế sofa' },
          { code: 'TV_AREA', name: 'TV Area', name_vi: 'Khu vực TV' },
          { code: 'COFFEE_TABLE_AREA', name: 'Coffee Table Area', name_vi: 'Khu vực bàn trà' },
        ],
      },
      {
        code: 'KITCHEN_HOME',
        name: 'Home Kitchen',
        name_vi: 'Nhà bếp',
        children: [
          { code: 'KITCHEN_COUNTER', name: 'Kitchen Counter', name_vi: 'Quầy bếp' },
          { code: 'DINING_TABLE', name: 'Dining Table', name_vi: 'Bàn ăn' },
          { code: 'KITCHEN_SINK', name: 'Kitchen Sink', name_vi: 'Bồn rửa bếp' },
        ],
      },
      {
        code: 'BEDROOM',
        name: 'Bedroom',
        name_vi: 'Phòng ngủ',
        children: [
          { code: 'BED_AREA', name: 'Bed Area', name_vi: 'Khu vực giường' },
          { code: 'CLOSET_AREA', name: 'Closet Area', name_vi: 'Khu vực tủ quần áo' },
          { code: 'BEDROOM_DESK', name: 'Bedroom Desk', name_vi: 'Bàn trong phòng ngủ' },
        ],
      },
    ],
  },

  // 12. FAMILY
  {
    code: 'FAMILY',
    name: 'Family & Relationships',
    name_vi: 'Gia đình & quan hệ',
    description: 'Family life and interpersonal relationships.',
    description_vi: 'Đời sống gia đình và các mối quan hệ.',
    children: [
      {
        code: 'FAMILY_HOME',
        name: 'Family at Home',
        name_vi: 'Gia đình tại nhà',
        children: [
          { code: 'FAMILY_MEAL', name: 'Family Meal', name_vi: 'Bữa ăn gia đình' },
          { code: 'FAMILY_LIVING_ROOM', name: 'Family Living Room', name_vi: 'Gia đình trong phòng khách' },
          { code: 'FAMILY_KITCHEN', name: 'Family Kitchen', name_vi: 'Gia đình trong bếp' },
        ],
      },
      {
        code: 'SOCIAL_RELATIONSHIPS',
        name: 'Social Relationships',
        name_vi: 'Quan hệ xã hội',
        children: [
          { code: 'FRIENDS_MEETING', name: 'Friends Meeting', name_vi: 'Bạn bè gặp nhau' },
          { code: 'NEIGHBOR_INTERACTION', name: 'Neighbor Interaction', name_vi: 'Tương tác với hàng xóm' },
          { code: 'SOCIAL_GATHERING', name: 'Social Gathering', name_vi: 'Buổi tụ họp' },
        ],
      },
      {
        code: 'PERSONAL_LIFE',
        name: 'Personal Life',
        name_vi: 'Đời sống cá nhân',
        children: [
          { code: 'DAILY_ROUTINE', name: 'Daily Routine', name_vi: 'Sinh hoạt hằng ngày' },
          { code: 'WEEKEND_ACTIVITY', name: 'Weekend Activity', name_vi: 'Hoạt động cuối tuần' },
          { code: 'PERSONAL_PLANS', name: 'Personal Plans', name_vi: 'Kế hoạch cá nhân' },
        ],
      },
    ],
  },

  // 13. STREET & CITY
  {
    code: 'STREET_CITY',
    name: 'Street & City',
    name_vi: 'Đường phố & đô thị',
    description: 'Urban streets, sidewalks and city environments.',
    description_vi: 'Đường phố, vỉa hè và môi trường đô thị.',
    children: [
      {
        code: 'STREET_SCENE',
        name: 'Street Scene',
        name_vi: 'Cảnh đường phố',
        children: [
          { code: 'SIDEWALK', name: 'Sidewalk', name_vi: 'Vỉa hè' },
          { code: 'CROSSWALK', name: 'Crosswalk', name_vi: 'Vạch sang đường' },
          { code: 'STREET_CORNER', name: 'Street Corner', name_vi: 'Góc phố' },
        ],
      },
      {
        code: 'CITY_SQUARE',
        name: 'City Square',
        name_vi: 'Quảng trường',
        children: [
          { code: 'PUBLIC_SQUARE', name: 'Public Square', name_vi: 'Quảng trường công cộng' },
          { code: 'CITY_STATUE', name: 'City Statue', name_vi: 'Tượng trong thành phố' },
          { code: 'CITY_FOUNTAIN', name: 'City Fountain', name_vi: 'Đài phun nước' },
        ],
      },
      {
        code: 'PARKING',
        name: 'Parking',
        name_vi: 'Bãi đỗ xe',
        children: [
          { code: 'PARKING_LOT', name: 'Parking Lot', name_vi: 'Bãi đỗ xe' },
          { code: 'PARKING_GARAGE', name: 'Parking Garage', name_vi: 'Nhà để xe' },
          { code: 'PARKING_METER', name: 'Parking Meter', name_vi: 'Đồng hồ đỗ xe' },
        ],
      },
    ],
  },

  // 14. PARK & RECREATION
  {
    code: 'PARK_RECREATION',
    name: 'Parks & Recreation',
    name_vi: 'Công viên & giải trí',
    description: 'Parks, gardens and recreational outdoor spaces.',
    description_vi: 'Công viên, vườn và các khu vực giải trí ngoài trời.',
    children: [
      {
        code: 'CITY_PARK',
        name: 'City Park',
        name_vi: 'Công viên thành phố',
        children: [
          { code: 'PARK_BENCH', name: 'Park Bench', name_vi: 'Ghế công viên' },
          { code: 'PARK_LAWN', name: 'Park Lawn', name_vi: 'Bãi cỏ công viên' },
          { code: 'PARK_PATH', name: 'Park Path', name_vi: 'Lối đi công viên' },
        ],
      },
      {
        code: 'GARDEN',
        name: 'Garden',
        name_vi: 'Khu vườn',
        children: [
          { code: 'FLOWER_GARDEN', name: 'Flower Garden', name_vi: 'Vườn hoa' },
          { code: 'BOTANICAL_GARDEN', name: 'Botanical Garden', name_vi: 'Vườn thực vật' },
          { code: 'COMMUNITY_GARDEN', name: 'Community Garden', name_vi: 'Vườn cộng đồng' },
        ],
      },
      {
        code: 'PLAYGROUND',
        name: 'Playground',
        name_vi: 'Sân chơi',
        children: [
          { code: 'CHILDRENS_PLAYGROUND', name: "Children's Playground", name_vi: 'Sân chơi trẻ em' },
          { code: 'OUTDOOR_PLAY_AREA', name: 'Outdoor Play Area', name_vi: 'Khu vui chơi ngoài trời' },
          { code: 'RECREATION_FIELD', name: 'Recreation Field', name_vi: 'Sân sinh hoạt' },
        ],
      },
    ],
  },

  // 15. SPORTS & FITNESS
  {
    code: 'SPORTS_FITNESS',
    name: 'Sports & Fitness',
    name_vi: 'Thể thao & thể hình',
    description: 'Sports facilities, gyms and physical activities.',
    description_vi: 'Cơ sở thể thao, phòng gym và các hoạt động thể chất.',
    children: [
      {
        code: 'GYM',
        name: 'Gym',
        name_vi: 'Phòng gym',
        children: [
          { code: 'WEIGHT_AREA', name: 'Weight Area', name_vi: 'Khu tập tạ' },
          { code: 'CARDIO_AREA', name: 'Cardio Area', name_vi: 'Khu cardio' },
          { code: 'GYM_RECEPTION', name: 'Gym Reception', name_vi: 'Quầy lễ tân gym' },
        ],
      },
      {
        code: 'SPORTS_FIELD',
        name: 'Sports Field',
        name_vi: 'Sân thể thao',
        children: [
          { code: 'SOCCER_FIELD', name: 'Soccer Field', name_vi: 'Sân bóng đá' },
          { code: 'TENNIS_COURT', name: 'Tennis Court', name_vi: 'Sân tennis' },
          { code: 'BASKETBALL_COURT', name: 'Basketball Court', name_vi: 'Sân bóng rổ' },
        ],
      },
      {
        code: 'FITNESS_FACILITY',
        name: 'Fitness Facility',
        name_vi: 'Cơ sở thể dục',
        children: [
          { code: 'SWIMMING_POOL', name: 'Swimming Pool', name_vi: 'Hồ bơi' },
          { code: 'YOGA_ROOM', name: 'Yoga Room', name_vi: 'Phòng yoga' },
          { code: 'FITNESS_STUDIO', name: 'Fitness Studio', name_vi: 'Phòng tập thể dục' },
        ],
      },
    ],
  },

  // 16. ENTERTAINMENT
  {
    code: 'ENTERTAINMENT',
    name: 'Entertainment',
    name_vi: 'Giải trí & sự kiện',
    description: 'Entertainment venues and cultural activities.',
    description_vi: 'Địa điểm giải trí và hoạt động văn hóa.',
    children: [
      {
        code: 'CINEMA',
        name: 'Cinema',
        name_vi: 'Rạp chiếu phim',
        children: [
          { code: 'BOX_OFFICE', name: 'Box Office', name_vi: 'Quầy vé' },
          { code: 'CINEMA_HALL', name: 'Cinema Hall', name_vi: 'Phòng chiếu phim' },
          { code: 'CINEMA_LOBBY', name: 'Cinema Lobby', name_vi: 'Sảnh rạp chiếu phim' },
        ],
      },
      {
        code: 'THEATER',
        name: 'Theater',
        name_vi: 'Nhà hát',
        children: [
          { code: 'THEATER_STAGE', name: 'Theater Stage', name_vi: 'Sân khấu' },
          { code: 'THEATER_AUDIENCE', name: 'Theater Audience Area', name_vi: 'Khu vực khán giả' },
          { code: 'THEATER_TICKET_COUNTER', name: 'Theater Ticket Counter', name_vi: 'Quầy vé nhà hát' },
        ],
      },
      {
        code: 'MUSEUM_GALLERY',
        name: 'Museum & Gallery',
        name_vi: 'Bảo tàng & phòng trưng bày',
        children: [
          { code: 'MUSEUM_EXHIBIT', name: 'Museum Exhibit', name_vi: 'Khu trưng bày bảo tàng' },
          { code: 'ART_GALLERY', name: 'Art Gallery', name_vi: 'Phòng tranh' },
          { code: 'EXHIBITION_HALL', name: 'Exhibition Hall', name_vi: 'Sảnh triển lãm' },
        ],
      },
    ],
  },

  // 17. TOURISM
  {
    code: 'TOURISM',
    name: 'Tourism & Attractions',
    name_vi: 'Du lịch & điểm tham quan',
    description: 'Tourist destinations, attractions and travel activities.',
    description_vi: 'Điểm đến du lịch, địa điểm tham quan và hoạt động du lịch.',
    children: [
      {
        code: 'TOURIST_ATTRACTION',
        name: 'Tourist Attraction',
        name_vi: 'Điểm tham quan',
        children: [
          { code: 'HISTORIC_SITE', name: 'Historic Site', name_vi: 'Di tích lịch sử' },
          { code: 'FAMOUS_LANDMARK', name: 'Famous Landmark', name_vi: 'Danh thắng nổi tiếng' },
          { code: 'TOURIST_VIEWPOINT', name: 'Tourist Viewpoint', name_vi: 'Điểm ngắm cảnh' },
        ],
      },
      {
        code: 'TOUR_ACTIVITY',
        name: 'Tour Activity',
        name_vi: 'Hoạt động tham quan',
        children: [
          { code: 'GUIDED_TOUR', name: 'Guided Tour', name_vi: 'Tour có hướng dẫn' },
          { code: 'SIGHTSEEING', name: 'Sightseeing', name_vi: 'Tham quan' },
          { code: 'TOUR_GROUP', name: 'Tour Group', name_vi: 'Đoàn du lịch' },
        ],
      },
      {
        code: 'TRAVEL_INFORMATION',
        name: 'Travel Information',
        name_vi: 'Thông tin du lịch',
        children: [
          { code: 'TOURIST_INFORMATION_CENTER', name: 'Tourist Information Center', name_vi: 'Trung tâm thông tin du lịch' },
          { code: 'TOUR_MAP_AREA', name: 'Tour Map Area', name_vi: 'Khu bản đồ du lịch' },
          { code: 'TICKET_BOOTH', name: 'Ticket Booth', name_vi: 'Quầy vé tham quan' },
        ],
      },
    ],
  },

  // 18. CONSTRUCTION
  {
    code: 'CONSTRUCTION',
    name: 'Construction',
    name_vi: 'Công trường & xây dựng',
    description: 'Construction sites, maintenance and building work.',
    description_vi: 'Công trường xây dựng, bảo trì và thi công.',
    children: [
      {
        code: 'CONSTRUCTION_SITE',
        name: 'Construction Site',
        name_vi: 'Công trường',
        children: [
          { code: 'BUILDING_SITE', name: 'Building Site', name_vi: 'Công trường xây dựng' },
          { code: 'ROAD_CONSTRUCTION', name: 'Road Construction', name_vi: 'Công trường làm đường' },
          { code: 'BRIDGE_CONSTRUCTION', name: 'Bridge Construction', name_vi: 'Công trường xây cầu' },
        ],
      },
      {
        code: 'CONSTRUCTION_WORK',
        name: 'Construction Work',
        name_vi: 'Công việc xây dựng',
        children: [
          { code: 'PAINTING_WORK', name: 'Painting Work', name_vi: 'Công việc sơn' },
          { code: 'INSTALLATION_WORK', name: 'Installation Work', name_vi: 'Công việc lắp đặt' },
          { code: 'REPAIR_WORK', name: 'Repair Work', name_vi: 'Công việc sửa chữa' },
        ],
      },
      {
        code: 'CONSTRUCTION_EQUIPMENT',
        name: 'Construction Equipment',
        name_vi: 'Thiết bị xây dựng',
        children: [
          { code: 'CRANE_AREA', name: 'Crane Area', name_vi: 'Khu vực cần cẩu' },
          { code: 'SCAFFOLDING', name: 'Scaffolding', name_vi: 'Giàn giáo' },
          { code: 'CONSTRUCTION_MATERIALS', name: 'Construction Materials', name_vi: 'Vật liệu xây dựng' },
        ],
      },
    ],
  },

  // 19. FACTORY & INDUSTRY
  {
    code: 'FACTORY_INDUSTRY',
    name: 'Factory & Industry',
    name_vi: 'Nhà máy & công nghiệp',
    description: 'Factories, production areas and industrial facilities.',
    description_vi: 'Nhà máy, khu sản xuất và cơ sở công nghiệp.',
    children: [
      {
        code: 'PRODUCTION_AREA',
        name: 'Production Area',
        name_vi: 'Khu sản xuất',
        children: [
          { code: 'ASSEMBLY_LINE', name: 'Assembly Line', name_vi: 'Dây chuyền lắp ráp' },
          { code: 'MACHINE_AREA', name: 'Machine Area', name_vi: 'Khu máy móc' },
          { code: 'PRODUCTION_FLOOR', name: 'Production Floor', name_vi: 'Sàn sản xuất' },
        ],
      },
      {
        code: 'FACTORY_FACILITY',
        name: 'Factory Facility',
        name_vi: 'Khu vực nhà máy',
        children: [
          { code: 'FACTORY_ENTRANCE', name: 'Factory Entrance', name_vi: 'Lối vào nhà máy' },
          { code: 'FACTORY_OFFICE', name: 'Factory Office', name_vi: 'Văn phòng nhà máy' },
          { code: 'FACTORY_BREAK_ROOM', name: 'Factory Break Room', name_vi: 'Phòng nghỉ nhà máy' },
        ],
      },
      {
        code: 'INDUSTRIAL_MAINTENANCE',
        name: 'Industrial Maintenance',
        name_vi: 'Bảo trì công nghiệp',
        children: [
          { code: 'MACHINE_REPAIR', name: 'Machine Repair', name_vi: 'Sửa chữa máy móc' },
          { code: 'EQUIPMENT_INSPECTION', name: 'Equipment Inspection', name_vi: 'Kiểm tra thiết bị' },
          { code: 'MAINTENANCE_AREA', name: 'Maintenance Area', name_vi: 'Khu bảo trì' },
        ],
      },
    ],
  },

  // 20. WAREHOUSE & LOGISTICS
  {
    code: 'WAREHOUSE_LOGISTICS',
    name: 'Warehouse & Logistics',
    name_vi: 'Kho hàng & logistics',
    description: 'Warehouses, inventory and shipping operations.',
    description_vi: 'Kho hàng, tồn kho và hoạt động vận chuyển.',
    children: [
      {
        code: 'WAREHOUSE',
        name: 'Warehouse',
        name_vi: 'Nhà kho',
        children: [
          { code: 'STORAGE_AREA', name: 'Storage Area', name_vi: 'Khu lưu trữ' },
          { code: 'WAREHOUSE_SHELF', name: 'Warehouse Shelving', name_vi: 'Kệ kho hàng' },
          { code: 'LOADING_AREA', name: 'Loading Area', name_vi: 'Khu bốc xếp' },
        ],
      },
      {
        code: 'INVENTORY',
        name: 'Inventory',
        name_vi: 'Hàng tồn kho',
        children: [
          { code: 'INVENTORY_CHECK', name: 'Inventory Check', name_vi: 'Kiểm kê hàng hóa' },
          { code: 'PRODUCT_STORAGE', name: 'Product Storage', name_vi: 'Khu lưu sản phẩm' },
          { code: 'INVENTORY_SHELF', name: 'Inventory Shelf', name_vi: 'Kệ hàng tồn kho' },
        ],
      },
      {
        code: 'LOGISTICS',
        name: 'Logistics',
        name_vi: 'Logistics',
        children: [
          { code: 'LOADING_DOCK', name: 'Loading Dock', name_vi: 'Bến bốc hàng' },
          { code: 'DELIVERY_TRUCK', name: 'Delivery Truck', name_vi: 'Xe giao hàng' },
          { code: 'SHIPPING_AREA', name: 'Shipping Area', name_vi: 'Khu vận chuyển' },
        ],
      },
    ],
  },

  // 21. FARM & AGRICULTURE
  {
    code: 'FARM_AGRICULTURE',
    name: 'Farm & Agriculture',
    name_vi: 'Nông nghiệp',
    description: 'Farms, fields, gardens and agricultural activities.',
    description_vi: 'Trang trại, cánh đồng, vườn và hoạt động nông nghiệp.',
    children: [
      {
        code: 'FARM_FIELD',
        name: 'Farm Field',
        name_vi: 'Cánh đồng',
        children: [
          { code: 'CROP_FIELD', name: 'Crop Field', name_vi: 'Ruộng cây trồng' },
          { code: 'VEGETABLE_FIELD', name: 'Vegetable Field', name_vi: 'Ruộng rau' },
          { code: 'HARVEST_AREA', name: 'Harvest Area', name_vi: 'Khu thu hoạch' },
        ],
      },
      {
        code: 'FARM_BUILDING',
        name: 'Farm Building',
        name_vi: 'Khu nhà nông trại',
        children: [
          { code: 'BARN', name: 'Barn', name_vi: 'Chuồng/trại' },
          { code: 'FARM_STORAGE', name: 'Farm Storage', name_vi: 'Kho nông trại' },
          { code: 'FARM_WORKSHOP', name: 'Farm Workshop', name_vi: 'Xưởng nông trại' },
        ],
      },
      {
        code: 'FARM_ACTIVITY',
        name: 'Farm Activity',
        name_vi: 'Hoạt động nông trại',
        children: [
          { code: 'PLANTING', name: 'Planting', name_vi: 'Trồng cây' },
          { code: 'HARVESTING', name: 'Harvesting', name_vi: 'Thu hoạch' },
          { code: 'FARM_EQUIPMENT', name: 'Farm Equipment', name_vi: 'Thiết bị nông nghiệp' },
        ],
      },
    ],
  },

  // 22. HARBOR & MARITIME
  {
    code: 'HARBOR_MARITIME',
    name: 'Harbor & Maritime',
    name_vi: 'Cảng & đường thủy',
    description: 'Harbors, docks, ships and maritime transportation.',
    description_vi: 'Cảng, bến tàu, tàu thuyền và vận tải đường thủy.',
    children: [
      {
        code: 'DOCK_PIER',
        name: 'Dock & Pier',
        name_vi: 'Bến tàu',
        children: [
          { code: 'DOCK_AREA', name: 'Dock Area', name_vi: 'Khu bến cảng' },
          { code: 'PIER', name: 'Pier', name_vi: 'Cầu tàu' },
          { code: 'LOADING_DOCK_MARITIME', name: 'Maritime Loading Dock', name_vi: 'Bến bốc hàng đường thủy' },
        ],
      },
      {
        code: 'SHIP',
        name: 'Ship',
        name_vi: 'Tàu thuyền',
        children: [
          { code: 'PASSENGER_SHIP', name: 'Passenger Ship', name_vi: 'Tàu chở khách' },
          { code: 'CARGO_SHIP', name: 'Cargo Ship', name_vi: 'Tàu chở hàng' },
          { code: 'FERRY', name: 'Ferry', name_vi: 'Phà' },
        ],
      },
      {
        code: 'HARBOR_OPERATION',
        name: 'Harbor Operations',
        name_vi: 'Hoạt động cảng',
        children: [
          { code: 'CARGO_LOADING', name: 'Cargo Loading', name_vi: 'Bốc hàng' },
          { code: 'SHIP_MAINTENANCE', name: 'Ship Maintenance', name_vi: 'Bảo trì tàu' },
          { code: 'HARBOR_CONTROL', name: 'Harbor Control', name_vi: 'Điều phối cảng' },
        ],
      },
    ],
  },

  // 23. WEATHER & NATURE
  {
    code: 'WEATHER_NATURE',
    name: 'Weather & Nature',
    name_vi: 'Thời tiết & thiên nhiên',
    description: 'Weather conditions and natural environments.',
    description_vi: 'Điều kiện thời tiết và môi trường tự nhiên.',
    children: [
      {
        code: 'WEATHER',
        name: 'Weather',
        name_vi: 'Thời tiết',
        children: [
          { code: 'RAINY_WEATHER', name: 'Rainy Weather', name_vi: 'Thời tiết mưa' },
          { code: 'SUNNY_WEATHER', name: 'Sunny Weather', name_vi: 'Thời tiết nắng' },
          { code: 'CLOUDY_WEATHER', name: 'Cloudy Weather', name_vi: 'Thời tiết nhiều mây' },
        ],
      },
      {
        code: 'NATURAL_LANDSCAPE',
        name: 'Natural Landscape',
        name_vi: 'Cảnh quan tự nhiên',
        children: [
          { code: 'BEACH', name: 'Beach', name_vi: 'Bãi biển' },
          { code: 'MOUNTAIN', name: 'Mountain', name_vi: 'Núi' },
          { code: 'RIVER', name: 'River', name_vi: 'Sông' },
        ],
      },
      {
        code: 'OUTDOOR_NATURE',
        name: 'Outdoor Nature',
        name_vi: 'Thiên nhiên ngoài trời',
        children: [
          { code: 'FOREST', name: 'Forest', name_vi: 'Rừng' },
          { code: 'LAKE', name: 'Lake', name_vi: 'Hồ' },
          { code: 'COUNTRYSIDE', name: 'Countryside', name_vi: 'Nông thôn' },
        ],
      },
    ],
  },

  // 24. TECHNOLOGY
  {
    code: 'TECHNOLOGY',
    name: 'Technology',
    name_vi: 'Công nghệ & thiết bị',
    description: 'Computers, electronics and technology-related environments.',
    description_vi: 'Máy tính, thiết bị điện tử và môi trường công nghệ.',
    children: [
      {
        code: 'COMPUTER_WORKSPACE',
        name: 'Computer Workspace',
        name_vi: 'Khu vực máy tính',
        children: [
          { code: 'COMPUTER_DESK', name: 'Computer Desk', name_vi: 'Bàn máy tính' },
          { code: 'COMPUTER_ROOM', name: 'Computer Room', name_vi: 'Phòng máy tính' },
          { code: 'SERVER_ROOM', name: 'Server Room', name_vi: 'Phòng máy chủ' },
        ],
      },
      {
        code: 'ELECTRONICS',
        name: 'Electronics',
        name_vi: 'Thiết bị điện tử',
        children: [
          { code: 'ELECTRONICS_COUNTER', name: 'Electronics Counter', name_vi: 'Quầy điện tử' },
          { code: 'DEVICE_DISPLAY', name: 'Device Display', name_vi: 'Khu trưng bày thiết bị' },
          { code: 'REPAIR_CENTER', name: 'Repair Center', name_vi: 'Trung tâm sửa chữa' },
        ],
      },
      {
        code: 'TECH_SUPPORT',
        name: 'Technical Support',
        name_vi: 'Hỗ trợ kỹ thuật',
        children: [
          { code: 'HELP_DESK', name: 'Help Desk', name_vi: 'Bộ phận hỗ trợ' },
          { code: 'IT_SERVICE_AREA', name: 'IT Service Area', name_vi: 'Khu dịch vụ CNTT' },
          { code: 'TECHNICAL_LAB', name: 'Technical Lab', name_vi: 'Phòng kỹ thuật' },
        ],
      },
    ],
  },

  // 25. CUSTOMER SERVICE
  {
    code: 'CUSTOMER_SERVICE',
    name: 'Customer Service',
    name_vi: 'Chăm sóc khách hàng',
    description: 'Customer support, service desks and complaint handling.',
    description_vi: 'Hỗ trợ khách hàng, quầy dịch vụ và xử lý yêu cầu.',
    children: [
      {
        code: 'SERVICE_COUNTER',
        name: 'Service Counter',
        name_vi: 'Quầy dịch vụ',
        children: [
          { code: 'INFORMATION_DESK', name: 'Information Desk', name_vi: 'Quầy thông tin' },
          { code: 'CUSTOMER_SERVICE_DESK', name: 'Customer Service Desk', name_vi: 'Quầy chăm sóc khách hàng' },
          { code: 'TICKET_COUNTER', name: 'Ticket Counter', name_vi: 'Quầy bán vé' },
        ],
      },
      {
        code: 'CALL_CENTER',
        name: 'Call Center',
        name_vi: 'Trung tâm cuộc gọi',
        children: [
          { code: 'CALL_CENTER_DESK', name: 'Call Center Desk', name_vi: 'Bàn làm việc tổng đài' },
          { code: 'PHONE_SUPPORT', name: 'Phone Support', name_vi: 'Hỗ trợ qua điện thoại' },
          { code: 'CUSTOMER_HELP_LINE', name: 'Customer Help Line', name_vi: 'Đường dây hỗ trợ' },
        ],
      },
      {
        code: 'SERVICE_REPAIR',
        name: 'Service & Repair',
        name_vi: 'Dịch vụ & sửa chữa',
        children: [
          { code: 'SERVICE_CENTER', name: 'Service Center', name_vi: 'Trung tâm dịch vụ' },
          { code: 'REPAIR_COUNTER', name: 'Repair Counter', name_vi: 'Quầy sửa chữa' },
          { code: 'WARRANTY_SERVICE', name: 'Warranty Service', name_vi: 'Dịch vụ bảo hành' },
        ],
      },
    ],
  },

  // 26. MEETINGS & EVENTS
  {
    code: 'MEETINGS_EVENTS',
    name: 'Meetings & Events',
    name_vi: 'Hội họp & sự kiện',
    description: 'Business meetings, conferences and professional events.',
    description_vi: 'Cuộc họp, hội nghị và sự kiện chuyên nghiệp.',
    children: [
      {
        code: 'BUSINESS_MEETING',
        name: 'Business Meeting',
        name_vi: 'Cuộc họp công việc',
        children: [
          { code: 'MEETING_TABLE', name: 'Meeting Table', name_vi: 'Bàn họp' },
          { code: 'PRESENTATION_AREA', name: 'Presentation Area', name_vi: 'Khu vực thuyết trình' },
          { code: 'PROJECTOR_AREA', name: 'Projector Area', name_vi: 'Khu vực máy chiếu' },
        ],
      },
      {
        code: 'CONFERENCE',
        name: 'Conference',
        name_vi: 'Hội nghị',
        children: [
          { code: 'CONFERENCE_STAGE', name: 'Conference Stage', name_vi: 'Sân khấu hội nghị' },
          { code: 'CONFERENCE_SEATING', name: 'Conference Seating', name_vi: 'Khu vực ghế hội nghị' },
          { code: 'CONFERENCE_REGISTRATION', name: 'Conference Registration', name_vi: 'Quầy đăng ký hội nghị' },
        ],
      },
      {
        code: 'EVENT',
        name: 'Event',
        name_vi: 'Sự kiện',
        children: [
          { code: 'EVENT_HALL', name: 'Event Hall', name_vi: 'Sảnh sự kiện' },
          { code: 'EVENT_STAGE', name: 'Event Stage', name_vi: 'Sân khấu sự kiện' },
          { code: 'EVENT_RECEPTION', name: 'Event Reception', name_vi: 'Quầy đón khách sự kiện' },
        ],
      },
    ],
  },

  // 27. REAL ESTATE
  {
    code: 'REAL_ESTATE',
    name: 'Real Estate',
    name_vi: 'Bất động sản',
    description: 'Property, housing and real estate activities.',
    description_vi: 'Nhà ở, bất động sản và các hoạt động liên quan.',
    children: [
      {
        code: 'RESIDENTIAL_PROPERTY',
        name: 'Residential Property',
        name_vi: 'Bất động sản nhà ở',
        children: [
          { code: 'HOUSE', name: 'House', name_vi: 'Nhà ở' },
          { code: 'APARTMENT', name: 'Apartment', name_vi: 'Căn hộ' },
          { code: 'CONDOMINIUM', name: 'Condominium', name_vi: 'Chung cư' },
        ],
      },
      {
        code: 'PROPERTY_VIEWING',
        name: 'Property Viewing',
        name_vi: 'Xem bất động sản',
        children: [
          { code: 'PROPERTY_ENTRANCE', name: 'Property Entrance', name_vi: 'Lối vào bất động sản' },
          { code: 'PROPERTY_LIVING_ROOM', name: 'Property Living Room', name_vi: 'Phòng khách nhà mẫu' },
          { code: 'PROPERTY_KITCHEN', name: 'Property Kitchen', name_vi: 'Nhà bếp nhà mẫu' },
        ],
      },
      {
        code: 'REAL_ESTATE_OFFICE',
        name: 'Real Estate Office',
        name_vi: 'Văn phòng bất động sản',
        children: [
          { code: 'AGENT_DESK', name: "Agent's Desk", name_vi: 'Bàn nhân viên môi giới' },
          { code: 'PROPERTY_RECEPTION', name: 'Property Reception', name_vi: 'Quầy lễ tân bất động sản' },
          { code: 'PROPERTY_MEETING_ROOM', name: 'Property Meeting Room', name_vi: 'Phòng họp bất động sản' },
        ],
      },
    ],
  },

  // 28. MEDIA & COMMUNICATION
  {
    code: 'MEDIA_COMMUNICATION',
    name: 'Media & Communication',
    name_vi: 'Truyền thông & giao tiếp',
    description: 'Media, communication and information environments.',
    description_vi: 'Môi trường truyền thông, giao tiếp và cung cấp thông tin.',
    children: [
      {
        code: 'MEDIA_OFFICE',
        name: 'Media Office',
        name_vi: 'Văn phòng truyền thông',
        children: [
          { code: 'NEWSROOM', name: 'Newsroom', name_vi: 'Tòa soạn' },
          { code: 'MEDIA_DESK', name: 'Media Desk', name_vi: 'Bàn làm việc truyền thông' },
          { code: 'EDITING_ROOM', name: 'Editing Room', name_vi: 'Phòng biên tập' },
        ],
      },
      {
        code: 'BROADCASTING',
        name: 'Broadcasting',
        name_vi: 'Phát sóng',
        children: [
          { code: 'RADIO_STUDIO', name: 'Radio Studio', name_vi: 'Phòng thu radio' },
          { code: 'TV_STUDIO', name: 'TV Studio', name_vi: 'Trường quay truyền hình' },
          { code: 'RECORDING_STUDIO', name: 'Recording Studio', name_vi: 'Phòng thu âm' },
        ],
      },
      {
        code: 'COMMUNICATION',
        name: 'Communication',
        name_vi: 'Giao tiếp',
        children: [
          { code: 'PHONE_CALL', name: 'Phone Call', name_vi: 'Cuộc gọi điện thoại' },
          { code: 'VIDEO_CALL', name: 'Video Call', name_vi: 'Cuộc gọi video' },
          { code: 'PUBLIC_ANNOUNCEMENT', name: 'Public Announcement', name_vi: 'Thông báo công cộng' },
        ],
      },
    ],
  },

  // 29. PERSONAL SERVICES
  {
    code: 'PERSONAL_SERVICES',
    name: 'Personal Services',
    name_vi: 'Dịch vụ cá nhân',
    description: 'Personal care and everyday service businesses.',
    description_vi: 'Dịch vụ chăm sóc cá nhân và các dịch vụ hằng ngày.',
    children: [
      {
        code: 'HAIR_SALON',
        name: 'Hair Salon',
        name_vi: 'Tiệm làm tóc',
        children: [
          { code: 'SALON_CHAIR', name: 'Salon Chair', name_vi: 'Ghế làm tóc' },
          { code: 'SALON_WASH_AREA', name: 'Salon Wash Area', name_vi: 'Khu gội đầu' },
          { code: 'SALON_RECEPTION', name: 'Salon Reception', name_vi: 'Quầy lễ tân salon' },
        ],
      },
      {
        code: 'LAUNDRY',
        name: 'Laundry',
        name_vi: 'Tiệm giặt ủi',
        children: [
          { code: 'LAUNDRY_COUNTER', name: 'Laundry Counter', name_vi: 'Quầy giặt ủi' },
          { code: 'WASHING_AREA', name: 'Washing Area', name_vi: 'Khu giặt' },
          { code: 'DRY_CLEANING_AREA', name: 'Dry Cleaning Area', name_vi: 'Khu giặt khô' },
        ],
      },
      {
        code: 'PERSONAL_CARE',
        name: 'Personal Care',
        name_vi: 'Chăm sóc cá nhân',
        children: [
          { code: 'SPA', name: 'Spa', name_vi: 'Spa' },
          { code: 'NAIL_SALON', name: 'Nail Salon', name_vi: 'Tiệm làm móng' },
          { code: 'BEAUTY_SALON', name: 'Beauty Salon', name_vi: 'Salon làm đẹp' },
        ],
      },
    ],
  },

  // 30. LIBRARY & INFORMATION
  {
    code: 'LIBRARY_INFORMATION',
    name: 'Library & Information',
    name_vi: 'Thư viện & thông tin',
    description: 'Libraries, information centers and research facilities.',
    description_vi: 'Thư viện, trung tâm thông tin và cơ sở nghiên cứu.',
    children: [
      {
        code: 'LIBRARY',
        name: 'Library',
        name_vi: 'Thư viện',
        children: [
          { code: 'READING_AREA', name: 'Reading Area', name_vi: 'Khu vực đọc sách' },
          { code: 'BOOKSHELF', name: 'Bookshelf', name_vi: 'Kệ sách' },
          { code: 'LIBRARY_LOBBY', name: 'Library Lobby', name_vi: 'Sảnh thư viện' },
        ],
      },
      {
        code: 'INFORMATION_CENTER',
        name: 'Information Center',
        name_vi: 'Trung tâm thông tin',
        children: [
          { code: 'INFORMATION_DESK_LIB', name: 'Information Desk', name_vi: 'Quầy thông tin' },
          { code: 'COMPUTER_STATION', name: 'Computer Station', name_vi: 'Trạm máy tính' },
          { code: 'RESEARCH_AREA', name: 'Research Area', name_vi: 'Khu nghiên cứu' },
        ],
      },
      {
        code: 'ARCHIVE',
        name: 'Archive',
        name_vi: 'Lưu trữ',
        children: [
          { code: 'DOCUMENT_STORAGE', name: 'Document Storage', name_vi: 'Kho lưu trữ tài liệu' },
          { code: 'ARCHIVE_ROOM', name: 'Archive Room', name_vi: 'Phòng lưu trữ' },
          { code: 'RECORDS_OFFICE', name: 'Records Office', name_vi: 'Văn phòng hồ sơ' },
        ],
      },
    ],
  },
];

/**
 * Helper function để expand taxonomy thành flat array với parent_id
 */
export function expandContextTaxonomy(): ContextSeed[] {
  const contexts: ContextSeed[] = [];
  let sortOrder = 1;

  for (const level0 of CONTEXT_TAXONOMY) {
    const p0 = [level0.name];
    contexts.push({
      name: level0.name,
      name_en: level0.name,
      name_vi: level0.name_vi,
      code: level0.code,
      description: level0.description,
      description_vi: level0.description_vi,
      level: 0,
      sort_order: sortOrder++,
      is_selectable: false,
      status: 'ACTIVE',
      domains: ALL_PRACTICE_DOMAINS,
      parent_id: undefined,
      path: p0,
      path_string: p0.join(' > '),
    });

    for (const level1 of level0.children) {
      const p1 = [...p0, level1.name];
      contexts.push({
        name: level1.name,
        name_en: level1.name,
        name_vi: level1.name_vi,
        code: level1.code,
        level: 1,
        sort_order: sortOrder++,
        is_selectable: true,
        status: 'ACTIVE',
        domains: ALL_PRACTICE_DOMAINS,
        parent_id: undefined,
        path: p1,
        path_string: p1.join(' > '),
      });

      for (const level2 of level1.children) {
        const p2 = [...p1, level2.name];
        contexts.push({
          name: level2.name,
          name_en: level2.name,
          name_vi: level2.name_vi,
          code: level2.code,
          level: 2,
          sort_order: sortOrder++,
          is_selectable: true,
          status: 'ACTIVE',
          domains: ALL_PRACTICE_DOMAINS,
          parent_id: undefined,
          path: p2,
          path_string: p2.join(' > '),
        });
      }
    }
  }

  return contexts;
}
