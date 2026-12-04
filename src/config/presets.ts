import type { DonateTier, RegularDonor } from '../types/chat';

export interface StreamTopic {
  id: string;
  label: string;
  prompt: string;
  icon: string;
}

export const STREAM_TOPICS: StreamTopic[] = [
  {
    id: 'yapping',
    label: 'Yapping bàn tán tự do cùng streamer',
    prompt: 'Trò chuyện tự do về game, đời sống, công nghệ, giải trí và những điều cộng đồng đang quan tâm.',
    icon: '💬',
  },
  {
    id: 'chill-talk',
    label: 'Chơi game chill & tâm sự chuyện đời',
    prompt: 'Streamer chơi game nhẹ nhàng và trò chuyện thân mật về những chuyện thường ngày, lựa chọn cá nhân và trải nghiệm cuộc sống.',
    icon: '🎮',
  },
  {
    id: 'meta-skill',
    label: 'Bàn luận meta game & kỹ năng',
    prompt: 'Streamer phân tích meta, cách luyện tập và lựa chọn chiến thuật; người xem có thể chia sẻ góc nhìn hoặc hỏi cách xử lý.',
    icon: '🧠',
  },
  {
    id: 'advice',
    label: 'Góc tư vấn & giải đáp thắc mắc',
    prompt: 'Streamer nhận câu hỏi và góp ý về game, học tập, công việc và các tình huống đời thường theo cách gần gũi.',
    icon: '💬',
  },
  {
    id: 'life-stories',
    label: 'Kể chuyện nghề & trải nghiệm cá nhân',
    prompt: 'Streamer kể chuyện hậu trường công việc, bài học rút ra và những trải nghiệm cá nhân đáng nhớ.',
    icon: '📖',
  },
  {
    id: 'fun-debate',
    label: 'Tranh luận vui các chủ đề nóng',
    prompt: 'Streamer cùng người xem trao đổi các quan điểm đang được bàn tán theo hướng hài hước, tôn trọng và không công kích.',
    icon: '🔥',
  },
  {
    id: 'community-chat',
    label: 'Chuyện thường ngày & góc nhìn khác biệt',
    prompt: 'Streamer trò chuyện tự nhiên với cộng đồng về thói quen, sở thích, các quyết định trong đời và những ý kiến trái chiều thú vị.',
    icon: '☕',
  },
];

export interface DonatePreset {
  amount: number;
  tier: DonateTier;
  color: string;
  label: string;
}

export const DONATE_PRESETS: DonatePreset[] = [
  { amount: 10_000, tier: 'blue', color: '#58a6ff', label: '10.000đ' },
  { amount: 20_000, tier: 'blue', color: '#58a6ff', label: '20.000đ' },
  { amount: 50_000, tier: 'teal', color: '#2dd4bf', label: '50.000đ' },
  { amount: 100_000, tier: 'yellow', color: '#facc15', label: '100.000đ' },
  { amount: 200_000, tier: 'orange', color: '#fb923c', label: '200.000đ' },
  { amount: 500_000, tier: 'pink', color: '#fb7185', label: '500.000đ' },
];

export const REGULAR_DONORS: RegularDonor[] = [
  {
    username: 'Kenji_Tokyo',
    color: '#67c7ff',
    biography: 'Kỹ sư cầu nối làm việc tại Nhật, hay thức khuya OT và nhớ những món ăn Việt Nam.',
  },
  {
    username: 'Dr_MinhAnh',
    color: '#8ce0b5',
    biography: 'Bác sĩ nội trú thường trực đêm ở bệnh viện, tranh thủ giờ nghỉ nghe stream cho đỡ buồn ngủ.',
  },
  {
    username: 'BaChu_XuongCoKhi',
    color: '#ffc36b',
    biography: 'Chủ xưởng cơ khí nhỏ ở Bình Dương, buổi tối nhâm nhi trà đặc và chốt đơn hàng.',
  },
  {
    username: 'HoangTu_TayHo',
    color: '#e6a1ff',
    biography: 'Thanh niên Hà Nội mê xe cộ, đồng hồ cơ và thỉnh thoảng đi du lịch bụi ở nước ngoài.',
  },
  {
    username: 'Huy_CanhNen',
    color: '#ff8e9e',
    biography: 'Trader hay thức đêm canh biểu đồ tài chính, lúc lãi lúc lỗ và thích tâm sự chuyện đời.',
  },
  {
    username: 'Linh_Designer',
    color: '#a9a4ff',
    biography: 'Freelancer thiết kế đồ họa ở Đà Nẵng, thường làm xuyên đêm với khách hàng nước ngoài.',
  },
];

export const CHAT_BATCH_SIZE = 15;
export const CHAT_REFILL_THRESHOLD = 5;
export const MAX_VISIBLE_MESSAGES = 9;
export const MIN_TOPIC_ARC_BATCHES = 2;
export const MAX_TOPIC_ARC_BATCHES = 3;

export function getDonatePreset(amount: number): DonatePreset {
  return DONATE_PRESETS.find((preset) => preset.amount === amount) ?? DONATE_PRESETS[0];
}
