import type { GeneratedChatMessage, StreamConfig } from '../types/chat';

const GEMINI_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';

interface GeminiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
  error?: {
    message?: string;
    status?: string;
  };
}

const RESPONSE_SCHEMA = {
  type: 'ARRAY',
  items: {
    type: 'OBJECT',
    properties: {
      username: { type: 'STRING' },
      color: { type: 'STRING' },
      text: { type: 'STRING' },
      isDonate: { type: 'BOOLEAN' },
      donateAmount: { type: 'INTEGER' },
    },
    required: ['username', 'color', 'text', 'isDonate', 'donateAmount'],
  },
};

function createSystemPrompt(config: StreamConfig): string {
  const donationInstruction = config.donationsEnabled
    ? 'Trong số 40 tin, tạo ngẫu nhiên 4 đến 6 tin donate (10–15%). Donate phải có isDonate=true và donateAmount là một trong: 10000, 20000, 50000, 100000, 200000, 500000. Lời nhắn donate nằm trong text, ngắn và tự nhiên.'
    : 'Không tạo donate. Mọi tin phải có isDonate=false và donateAmount=0.';

  return [
    'Bạn đang mô phỏng cộng đồng người xem livestream Việt Nam đa dạng, chân thực, đang chat trực tiếp.',
    `Bối cảnh: ${config.topic}`,
    'Tạo đúng 40 tin nhắn độc lập theo thứ tự phản ứng tự nhiên.',
    'Nick phải đa dạng như mạng xã hội/game thủ Việt: có thể viết thường, teencode, tên game, biệt danh.',
    'Mỗi nick có màu HEX nổi bật, tương phản tốt trên nền tối (dạng #RRGGBB).',
    'Mỗi câu chat ngắn gọn 3–15 từ, tự nhiên như người thật; pha trộn khen, khịa vui, backseat gamer, hỏi thăm, spam biểu cảm/teencode.',
    'Tuyệt đối không dùng văn phong AI cứng nhắc, không viết lời dẫn, tiêu đề, markdown hay giải thích.',
    donationInstruction,
    'Trả về duy nhất dữ liệu JSON đúng schema. Không thêm text ngoài JSON.',
  ].join('\n');
}

function isGeneratedMessage(value: unknown): value is GeneratedChatMessage {
  if (typeof value !== 'object' || value === null) return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.username === 'string' &&
    typeof item.color === 'string' &&
    /^#[0-9a-fA-F]{6}$/.test(item.color) &&
    typeof item.text === 'string' &&
    typeof item.isDonate === 'boolean' &&
    typeof item.donateAmount === 'number'
  );
}

function parseMessages(payload: GeminiResponse, donationsEnabled: boolean): GeneratedChatMessage[] {
  const text = payload.candidates?.[0]?.content?.parts
    ?.map((part) => part.text ?? '')
    .join('')
    .trim();

  if (!text) {
    throw new Error('Gemini không trả về nội dung chat. Vui lòng thử lại.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Gemini trả về dữ liệu JSON không hợp lệ. Vui lòng thử lại.');
  }

  if (!Array.isArray(parsed) || parsed.length !== 40 || !parsed.every(isGeneratedMessage)) {
    throw new Error('Dữ liệu Gemini không đúng định dạng lô 40 tin nhắn.');
  }

  const allowedAmounts = new Set([10_000, 20_000, 50_000, 100_000, 200_000, 500_000]);
  const donations = parsed.filter((message) => message.isDonate);
  if (
    donations.some((message) => !allowedAmounts.has(message.donateAmount)) ||
    parsed.some((message) => !message.isDonate && message.donateAmount !== 0) ||
    (donationsEnabled && (donations.length < 4 || donations.length > 6)) ||
    (!donationsEnabled && donations.length > 0)
  ) {
    throw new Error('Dữ liệu Donate của Gemini không hợp lệ theo cấu hình hiện tại.');
  }

  return parsed;
}

export async function generateChatBatch(
  config: StreamConfig,
  signal: AbortSignal,
): Promise<GeneratedChatMessage[]> {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('Chưa cấu hình VITE_GEMINI_API_KEY trong file .env');
  }

  let response: Response;
  try {
    response = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({
        system_instruction: {
          parts: [{ text: createSystemPrompt(config) }],
        },
        contents: [{ role: 'user', parts: [{ text: 'Tạo lô chat livestream tiếp theo.' }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
          temperature: 0.95,
        },
      }),
    });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new Error('Không thể kết nối Gemini. Kiểm tra mạng và thử lại.');
  }

  if (!response.ok) {
    if (response.status === 429) {
      throw new Error('Gemini đang giới hạn tần suất (429). Vui lòng chờ một chút rồi thử lại.');
    }
    if (response.status === 400 || response.status === 401 || response.status === 403) {
      throw new Error(`Gemini từ chối API Key (HTTP ${response.status}). Hãy kiểm tra key và quyền truy cập Gemini API.`);
    }
    throw new Error(`Gemini gặp lỗi HTTP ${response.status}. Vui lòng thử lại sau.`);
  }

  let payload: GeminiResponse;
  try {
    payload = (await response.json()) as GeminiResponse;
  } catch {
    throw new Error('Không đọc được phản hồi từ Gemini. Vui lòng thử lại.');
  }

  return parseMessages(payload, config.donationsEnabled);
}
