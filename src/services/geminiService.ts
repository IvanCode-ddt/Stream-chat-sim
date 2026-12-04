import type { ChatMessage, GeneratedChatBatch, GeneratedChatMessage, StreamConfig } from '../types/chat';
import { CHAT_BATCH_SIZE } from '../config/presets';

const GEMINI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';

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
  type: 'OBJECT',
  properties: {
    activeTopic: { type: 'STRING' },
    topicShifted: { type: 'BOOLEAN' },
    messages: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          user: { type: 'STRING' },
          msg: { type: 'STRING' },
          color: { type: 'STRING' },
          replyTo: { type: 'STRING' },
          isDonate: { type: 'BOOLEAN' },
          amount: { type: 'STRING' },
        },
        required: ['user', 'msg', 'color', 'replyTo', 'isDonate', 'amount'],
      },
    },
  },
  required: ['activeTopic', 'topicShifted', 'messages'],
};

function createSystemPrompt(
  config: StreamConfig,
  shouldEvolveTopic: boolean,
  recentMessages: ChatMessage[],
): string {
  const donationInstruction = config.donationsEnabled
    ? 'Tạo đúng 2 tin donate trong 15 tin. Mỗi tin donate có lời nhắn cụ thể, duyên dáng, đáng để streamer phản hồi. Đặt isDonate=true và amount là chuỗi một trong: "10000", "20000", "50000", "100000", "200000", "500000".'
    : 'Không tạo donate. Mọi tin phải có isDonate=false và amount là chuỗi rỗng.';
  const topicArcInstruction = shouldEvolveTopic
    ? [
        'ĐÃ ĐẾN LÚC LÁI SANG MỘT CHỦ ĐỀ MỚI CÓ LIÊN QUAN LOGIC.',
        `Năm tin gần nhất của mạch trước: ${JSON.stringify(recentMessages.slice(-5).map(({ username, text }) => ({ username, text })))}`,
        'Nối tiếp một chi tiết hoặc góc nhìn trong đoạn chat trên để chuyển mềm sang chủ đề mới; ví dụ từ meta CS2 sang cân bằng đam mê-công việc, rồi sang trải nghiệm du lịch/công tác.',
        'Đặt activeTopic thành tên ngắn gọn cho chủ đề mới và topicShifted=true. Không đổi chủ đề đột ngột, không tóm tắt hay lặp nguyên văn tin cũ.',
      ].join('\n')
    : [
        'Đây là một phần của topic arc: giữ chủ đề hiện tại, khai thác thêm góc nhìn và không tự chuyển sang chủ đề khác.',
        'Đặt activeTopic là tên ngắn gọn của chủ đề hiện tại và topicShifted=false.',
      ].join('\n');

  return [
    'Bạn viết hội thoại tự nhiên cho cộng đồng viewer Việt Nam đang xem livestream.',
    `Chủ đề hiện tại: ${config.topic}`,
    `Tạo đúng ${CHAT_BATCH_SIZE} tin nhắn. Mỗi trường msg dài 15–40 từ, tự nhiên như chat thật và có một ý riêng.`,
    'Tận dụng hiểu biết nội tại về xu hướng, văn hóa mạng, công nghệ, game và mối quan tâm của giới trẻ Việt Nam/thế giới trong 1–3 năm gần đây (2024–2026) như chất liệu phù hợp; không giả vờ tra cứu tin tức thời gian thực.',
    'Persona streamer chỉ là phông nền: nam, 22 tuổi, chơi giỏi FPS (đặc biệt CS2) và nhiều game khác; stream là sở thích phụ, thu nhập chính cao từ kinh doanh, đầu tư và vận hành doanh nghiệp công nghệ; từng trải nghiệm hầu hết các nước phát triển.',
    'Không biến streamer thành trung tâm mọi câu chuyện, không nịnh bợ/tung hô và không lặp chuyện tiền bạc hay công ty. Thỉnh thoảng hỏi ngang hàng về công nghệ, đầu tư, văn hóa ở nước phát triển hoặc một pha xử lý game; xen kẽ chuyện đời sống, giải trí và sở thích bình thường.',
    'Trong mỗi lô, đúng 6/15 tin (40%) là viewer tương tác chéo: phản biện lịch sự, trêu vui hoặc bổ sung ý cho viewer khác. replyTo phải là tên viewer được nhắc tới và msg phải bắt đầu bằng @TenViewer, khớp chính xác tên trong replyTo.',
    'Với 9 tin còn lại, viewer nói trực tiếp với streamer: hỏi ý kiến mở, chia sẻ trải nghiệm ngắn rồi hỏi tiếp, hoặc nêu quan điểm lịch sự. Đặt replyTo là chuỗi rỗng.',
    'Dùng nick đa dạng, ngắn gọn, không dấu cách nếu có thể; màu nick HEX nổi bật dạng #RRGGBB. Tránh lặp tên, cấu trúc câu, spam biểu cảm và lặp máy móc từ khóa chủ đề.',
    topicArcInstruction,
    donationInstruction,
    'Trả về duy nhất object JSON theo responseSchema, không markdown hay văn bản ngoài JSON.',
  ].join('\n');
}

export function getGeminiApiKey(): string {
  return import.meta.env.VITE_GEMINI_API_KEY?.trim() ?? '';
}

function isGeneratedMessage(value: unknown): value is GeneratedChatMessage {
  if (typeof value !== 'object' || value === null) return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.user === 'string' &&
    item.user.trim().length > 0 &&
    typeof item.msg === 'string' &&
    item.msg.trim().length > 0 &&
    typeof item.color === 'string' &&
    /^#[0-9a-fA-F]{6}$/.test(item.color) &&
    typeof item.replyTo === 'string' &&
    typeof item.isDonate === 'boolean' &&
    typeof item.amount === 'string'
  );
}

function isGeneratedBatch(value: unknown): value is GeneratedChatBatch {
  if (typeof value !== 'object' || value === null) return false;
  const batch = value as Record<string, unknown>;
  return (
    typeof batch.activeTopic === 'string' &&
    batch.activeTopic.trim().length > 0 &&
    typeof batch.topicShifted === 'boolean' &&
    Array.isArray(batch.messages) &&
    batch.messages.length === CHAT_BATCH_SIZE &&
    batch.messages.every(isGeneratedMessage)
  );
}

function parseBatch(
  payload: GeminiResponse,
  donationsEnabled: boolean,
  recentMessages: ChatMessage[],
): GeneratedChatBatch {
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

  if (!isGeneratedBatch(parsed)) {
    throw new Error(`Dữ liệu Gemini không đúng định dạng lô ${CHAT_BATCH_SIZE} tin nhắn.`);
  }

  const allowedAmounts = new Set(['10000', '20000', '50000', '100000', '200000', '500000']);
  const donations = parsed.messages.filter((message) => message.isDonate);
  const crossTalkMessages = parsed.messages.filter((message) => message.replyTo.trim().length > 0);
  const knownViewers = new Set([
    ...parsed.messages.map((message) => message.user.toLocaleLowerCase()),
    ...recentMessages.map((message) => message.username.toLocaleLowerCase()),
  ]);
  if (
    donations.some((message) => !allowedAmounts.has(message.amount)) ||
    parsed.messages.some((message) => !message.isDonate && message.amount !== '') ||
    parsed.messages.some((message) => !message.replyTo && /^@[\p{L}\p{N}_.-]+/u.test(message.msg.trimStart())) ||
    (donationsEnabled && donations.length !== 2) ||
    (!donationsEnabled && donations.length > 0) ||
    crossTalkMessages.length !== 6 ||
    crossTalkMessages.some((message) => {
      const replyTo = message.replyTo.toLocaleLowerCase();
      const text = message.msg.trimStart().toLocaleLowerCase();
      const mention = `@${replyTo}`;
      const nextCharacter = text.slice(mention.length, mention.length + 1);
      return (
        message.user.toLocaleLowerCase() === replyTo ||
        !knownViewers.has(replyTo) ||
        !text.startsWith(mention) ||
        /^[\p{L}\p{N}_.-]$/u.test(nextCharacter)
      );
    })
  ) {
    throw new Error('Dữ liệu Gemini không đúng số lượng Donate hoặc tương tác chéo theo cấu hình hiện tại.');
  }

  return parsed;
}

export async function generateChatBatch(
  config: StreamConfig,
  signal: AbortSignal,
  shouldEvolveTopic = false,
  recentMessages: ChatMessage[] = [],
): Promise<GeneratedChatBatch> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error('Chưa cấu hình VITE_GEMINI_API_KEY trong file .env');
  }

  const requestBody = JSON.stringify({
    system_instruction: {
      parts: [{ text: createSystemPrompt(config, shouldEvolveTopic, recentMessages) }],
    },
    contents: [{ role: 'user', parts: [{ text: 'Tạo lô chat tiếp theo theo đúng mạch hội thoại và schema.' }] }],
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: RESPONSE_SCHEMA,
      temperature: 0.95,
    },
  });
  const requestModel = (model: string): Promise<Response> =>
    fetch(`${GEMINI_ENDPOINT}/${model}:generateContent?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: requestBody,
    });

  let response: Response;
  try {
    response = await requestModel('gemini-3.5-flash-lite');
    if (response.status === 404 || response.status === 503) {
      response = await requestModel('gemini-3.5-flash');
    }
  } catch (error) {
    if (signal.aborted) throw error;
    throw new Error('Không thể kết nối Gemini. Kiểm tra mạng và thử lại.');
  }

  if (!response.ok) {
    const errData = (await response.json().catch(() => null)) as GeminiResponse | null;
    const detail = errData?.error?.message || `HTTP ${response.status}`;
    if (response.status === 429) {
      throw new Error(`Gemini đang giới hạn tần suất (429): ${detail}`);
    }
    if (response.status === 400 || response.status === 401 || response.status === 403) {
      throw new Error(`Gemini từ chối API Key (HTTP ${response.status}): ${detail}`);
    }
    throw new Error(`Gemini API error: ${detail}`);
  }

  let payload: GeminiResponse;
  try {
    payload = (await response.json()) as GeminiResponse;
  } catch {
    throw new Error('Không đọc được phản hồi từ Gemini. Vui lòng thử lại.');
  }

  return parseBatch(payload, config.donationsEnabled, recentMessages);
}
