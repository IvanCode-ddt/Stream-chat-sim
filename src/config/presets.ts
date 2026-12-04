import type { DonateTier } from '../types/chat';

export interface StreamTopic {
  id: string;
  label: string;
  prompt: string;
  icon: string;
}

export const STREAM_TOPICS: StreamTopic[] = [
  {
    id: 'rank',
    label: 'Leo rank gặp đồng đội tạ',
    prompt: 'Streamer đang leo rank game MOBA, đồng đội mắc lỗi khiến cả team căng thẳng nhưng vẫn vui vẻ.',
    icon: '🎮',
  },
  {
    id: 'horror',
    label: 'Chơi game kinh dị đêm khuya',
    prompt: 'Streamer chơi game kinh dị một mình lúc đêm khuya, liên tục giật mình và khám phá.',
    icon: '👻',
  },
  {
    id: 'late-night',
    label: 'Tâm sự đêm khuya',
    prompt: 'Streamer trò chuyện gần gũi với người xem về cuộc sống, chuyện học hành và công việc lúc khuya.',
    icon: '🌙',
  },
  {
    id: 'boss',
    label: 'Gáy khét solo boss',
    prompt: 'Streamer tự tin solo một con boss khó trong game hành động, chat cổ vũ và trêu chọc.',
    icon: '⚔️',
  },
  {
    id: 'coding',
    label: 'Ngồi code dạo fix bug',
    prompt: 'Streamer vừa lập trình vừa nói chuyện, đang vật lộn tìm và sửa một bug khó chịu.',
    icon: '💻',
  },
  {
    id: 'unbox',
    label: 'Unbox đồ công nghệ',
    prompt: 'Streamer mở hộp và trải nghiệm món đồ công nghệ mới, chat hỏi thông số và giá tiền.',
    icon: '📦',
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

export const CHAT_BATCH_SIZE = 40;
export const CHAT_REFILL_THRESHOLD = 10;
export const MAX_CHAT_MESSAGES = 150;

export function getDonatePreset(amount: number): DonatePreset {
  return DONATE_PRESETS.find((preset) => preset.amount === amount) ?? DONATE_PRESETS[0];
}
