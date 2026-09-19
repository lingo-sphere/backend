import { ADMIN_ROLE, INSTRUCTOR_ROLE, STUDENT_ROLE } from "./auth.seed";

export const INIT_USER_PROFILES = [
  {
    user_id: "usr_admin_001",
    email: "admin@lingosphere.local",
    full_name: "LingoSphere Admin",
    avatar_url: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150",
    bio: "Quản trị viên hệ sinh thái LingoSphere.",
    role: ADMIN_ROLE,
    is_active: true,
    is_premium: true,
  },
  {
    user_id: "usr_teacher_001",
    email: "teacher@lingosphere.local",
    full_name: "Thầy Nguyễn Hoàng Nam (TOEIC 990)",
    avatar_url: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150",
    bio: "Giảng viên chuyên luyện thi TOEIC cấp tốc 750+ với 8 năm kinh nghiệm giảng dạy.",
    role: INSTRUCTOR_ROLE,
    is_active: true,
    is_premium: true,
  },
  {
    user_id: "usr_learner_001",
    email: "learner@lingosphere.local",
    full_name: "Trần Thị Mai Phương",
    avatar_url: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150",
    bio: "Mục tiêu đạt TOEIC 750+ để apply học bổng du học.",
    role: STUDENT_ROLE,
    is_active: true,
    is_premium: true,
  },
  {
    user_id: "usr_learner_002",
    email: "tuan.kiet@gmail.com",
    full_name: "Lê Tuấn Kiệt",
    avatar_url: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150",
    bio: "Đang mất gốc tiếng Anh, muốn cày lại TOEIC từ căn bản 500+.",
    role: STUDENT_ROLE,
    is_active: true,
    is_premium: false,
  },
];

export const INIT_GAMIFICATIONS = [
  {
    user_id: "usr_learner_001",
    xp: 2850,
    level: 4,
    streak_count: 14,
    longest_streak: 21,
    last_study_date: new Date().toISOString(),
    gems: 120,
    badges: [
      { id: "badge-01", name: "Khởi đầu ấn tượng", tier: "bronze", earned_at: "2026-08-15T00:00:00Z" },
      { id: "badge-02", name: "Chiến binh 7 ngày", tier: "silver", earned_at: "2026-08-22T00:00:00Z" },
      { id: "badge-03", name: "Bậc thầy từ vựng", tier: "gold", earned_at: "2026-08-28T00:00:00Z" },
    ],
  },
  {
    user_id: "usr_learner_002",
    xp: 940,
    level: 2,
    streak_count: 4,
    longest_streak: 7,
    last_study_date: new Date().toISOString(),
    gems: 45,
    badges: [
      { id: "badge-01", name: "Khởi đầu ấn tượng", tier: "bronze", earned_at: "2026-08-22T00:00:00Z" },
    ],
  },
];
