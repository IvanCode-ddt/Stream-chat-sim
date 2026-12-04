import type {
  ChatMessage,
  GeneratedChatBatch,
  GeneratedChatMessage,
  RegularDonor,
  StreamConfig,
} from '../types/chat';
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
  isNewTopicStart: boolean,
  recentMessages: ChatMessage[],
  donor: RegularDonor | null,
  donationPosition: number,
): string {
  const donationInstruction = donor
    ? [
        `Tạo DUY NHẤT 1 tin donate trong lô, gần vị trí thứ ${donationPosition} tính từ đầu lô.`,
        `Tin đó phải dùng chính xác user "${donor.username}" và color "${donor.color}".`,
        `Tiểu sử donor: ${donor.biography}`,
        'Nội dung tin donate dài 20–38 từ, bàn trực tiếp về chủ đề hiện tại đồng thời hé lộ tự nhiên một chi tiết đời sống/công việc trong tiểu sử.',
        'Tin donate thuộc nhóm 5 tin dài cuối, nói với streamer và có replyTo là chuỗi rỗng.',
        'Đặt isDonate=true và amount là chuỗi một trong "50000", "100000", "200000", "500000". 14 tin còn lại phải có isDonate=false và amount là chuỗi rỗng.',
      ].join('\n')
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
  const conversationStructure = isNewTopicStart
    ? [
        'Đây là lô mở đầu cho một chủ đề mới.',
        'BẮT BUỘC messages[0] là một viewer cụ thể khơi mào câu chuyện bằng chuyện cá nhân ngắn, thắc mắc thực tế, tình huống vừa gặp hoặc quan điểm gây tranh luận; nội dung 20–40 từ, tự nhiên như người thật mở lời.',
        'messages[0] không replyTo ai (replyTo="").',
        'messages[1] đến messages[14] phải phản hồi trực tiếp phát ngôn messages[0]: gọi @username người mở lời, đồng tình, phản biện lịch sự, hỏi chi tiết, kể trải nghiệm tương tự hoặc kéo streamer vào xin ý kiến về chính câu chuyện đó.',
        'Không nhảy sang chủ đề rời rạc giữa lô. Các câu sau có thể ngắn, vừa hoặc dài tự nhiên nhưng phải bám sát phát ngôn mở màn; không bắt buộc phân bố độ dài cứng.',
      ].join('\n')
    : [
        'Đây là lô nối tiếp của cùng chủ đề, không mở chủ đề mới.',
        `Năm tin nhắn gần nhất: ${JSON.stringify(recentMessages.slice(-5).map(({ username, text }) => ({ username, text })))}`,
        'Phát triển và đào sâu câu chuyện đang nói dở, hoặc lật sang một khía cạnh mới có liên quan trực tiếp; viewer có thể tiếp tục đối đáp với nhau hoặc hỏi streamer.',
        `Tạo đúng ${CHAT_BATCH_SIZE} tin nhắn, chia thành 3 nhóm đúng thứ tự: 5 tin ngắn 2–7 từ; 5 tin trung bình 8–18 từ; 5 tin dài 20–38 từ.`,
        '5 tin ngắn đầu chỉ để hùa theo, đồng tình, phản bác ngắn hoặc đùa vui với viewer khác; tuyệt đối không mở thêm ý mới. 5 tin trung bình tiếp theo trao đổi qua lại giữa viewer về chủ đề đang nói.',
        'Cả 10 tin ngắn và trung bình nên có replyTo là username viewer khác, đồng thời msg bắt đầu bằng @username đó. Không được tự reply chính mình.',
        '5 tin dài cuối nêu góc nhìn, kể trải nghiệm hoặc đặt câu hỏi mở cho streamer; replyTo có thể để chuỗi rỗng.',
      ].join('\n');

  return [
    'Bạn viết hội thoại tự nhiên cho cộng đồng viewer Việt Nam đang xem livestream.',
    `Chủ đề hiện tại: ${config.topic}`,
    `Tạo đúng ${CHAT_BATCH_SIZE} tin nhắn. Ưu tiên nội dung tự nhiên; sai lệch nhỏ về độ dài hoặc tỷ lệ tương tác không quan trọng.`,
    'Tận dụng hiểu biết nội tại về xu hướng, văn hóa mạng, công nghệ, game và mối quan tâm của giới trẻ Việt Nam/thế giới trong 1–3 năm gần đây (2024–2026) như chất liệu phù hợp; không giả vờ tra cứu tin tức thời gian thực.',
    'Persona streamer chỉ là phông nền: nam, 22 tuổi, chơi giỏi FPS (đặc biệt CS2) và nhiều game khác; stream là sở thích phụ, thu nhập chính cao từ kinh doanh, đầu tư và vận hành doanh nghiệp công nghệ; từng trải nghiệm hầu hết các nước phát triển.',
    'Không biến streamer thành trung tâm mọi câu chuyện, không nịnh bợ/tung hô và không lặp chuyện tiền bạc hay công ty. Thỉnh thoảng hỏi ngang hàng về công nghệ, đầu tư, văn hóa ở nước phát triển hoặc một pha xử lý game; xen kẽ chuyện đời sống, giải trí và sở thích bình thường.',
    'Dùng nick đa dạng, ngắn gọn, không dấu cách nếu có thể; màu nick HEX nổi bật dạng #RRGGBB. Tránh lặp tên, cấu trúc câu, spam biểu cảm và lặp máy móc từ khóa chủ đề.',
    topicArcInstruction,
    conversationStructure,
    donationInstruction,
    'Trả về duy nhất object JSON theo responseSchema, không markdown hay văn bản ngoài JSON.',
  ].join('\n');
}

export function getGeminiApiKey(): string {
  return import.meta.env.VITE_GEMINI_API_KEY?.trim() ?? '';
}

function sanitizeGeneratedMessage(value: unknown): GeneratedChatMessage {
  const item = typeof value === 'object' && value !== null
    ? value as Record<string, unknown>
    : {};
  const user = typeof item.user === 'string' ? item.user.trim() : '';
  const msg = typeof item.msg === 'string' ? item.msg.trim() : '';
  const color = typeof item.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(item.color)
    ? item.color
    : '#c084fc';
  const replyTo = typeof item.replyTo === 'string' ? item.replyTo.trim().replace(/^@/, '') : '';
  const amount = typeof item.amount === 'string'
    ? item.amount.trim()
    : typeof item.amount === 'number'
      ? String(item.amount)
      : '';

  return {
    user,
    msg,
    color,
    replyTo,
    isDonate: item.isDonate === true,
    amount,
  };
}

function parseBatch(
  payload: GeminiResponse,
  targetDonor: RegularDonor | null,
  fallbackTopic: string,
): GeneratedChatBatch {
  const text = payload.candidates?.[0]?.content?.parts
    ?.map((part) => part.text ?? '')
    .join('')
    .trim();

  if (!text) {
    throw new Error('Gemini không trả về nội dung chat. Vui lòng thử lại.');
  }

  const jsonText = text
    .replace(/^\s*```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/i, '')
    .trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Gemini trả về dữ liệu JSON không hợp lệ. Vui lòng thử lại.');
  }

  if (typeof parsed !== 'object' || parsed === null) {
    throw new Error('Phản hồi Gemini phải là một object JSON.');
  }
  const batch = parsed as Record<string, unknown>;
  if (!Array.isArray(batch.messages) || batch.messages.length === 0) {
    throw new Error('Phản hồi Gemini phải chứa ít nhất một tin nhắn.');
  }

  const messages = batch.messages
    .map(sanitizeGeneratedMessage)
    .filter((message) => message.user.length > 0 && message.msg.length > 0);

  for (const message of messages) {
    if (message.replyTo && !message.msg.includes('@')) {
      message.msg = `@${message.replyTo} ${message.msg}`;
    } else if (!message.replyTo) {
      const mention = message.msg.match(/^@([A-Za-z0-9_.-]+)/u);
      if (mention) message.replyTo = mention[1];
    }
  }

  if (!targetDonor) {
    for (const message of messages) {
      message.isDonate = false;
      message.amount = '';
    }
  } else if (messages.length > 0) {
    const donorMessage = messages.find((message) => message.user === targetDonor.username)
      ?? messages.find((message) => message.isDonate)
      ?? messages[messages.length - 1];
    donorMessage.user = targetDonor.username;
    donorMessage.color = targetDonor.color;
    donorMessage.replyTo = '';
    const donationBody = donorMessage.msg.replace(/^@[A-Za-z0-9_.-]+\s*/u, '').trim();
    donorMessage.msg = donationBody || 'Mình đang nghe cùng mọi người, cảm ơn streamer.';

    const validAmounts = new Set(['50000', '100000', '200000', '500000']);
    const digits = donorMessage.amount.replace(/\D/g, '');
    donorMessage.isDonate = true;
    donorMessage.amount = validAmounts.has(digits) ? digits : '100000';

    for (const message of messages) {
      if (message !== donorMessage) {
        message.isDonate = false;
        message.amount = '';
      }
    }
  }

  return {
    activeTopic: typeof batch.activeTopic === 'string' && batch.activeTopic.trim()
      ? batch.activeTopic.trim()
      : fallbackTopic,
    topicShifted: batch.topicShifted === true,
    messages,
  };
}

export async function generateChatBatch(
  config: StreamConfig,
  signal: AbortSignal,
  shouldEvolveTopic = false,
  isNewTopicStart = false,
  recentMessages: ChatMessage[] = [],
  donor: RegularDonor | null = null,
  donationPosition = 0,
): Promise<GeneratedChatBatch> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error('Chưa cấu hình VITE_GEMINI_API_KEY trong file .env');
  }

  const requestBody = JSON.stringify({
    system_instruction: {
      parts: [{
        text: createSystemPrompt(
          config,
          shouldEvolveTopic,
          isNewTopicStart,
          recentMessages,
          donor,
          donationPosition,
        ),
      }],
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
    const detail = error instanceof Error && error.message ? ` (${error.message})` : '';
    throw new Error(`Không thể kết nối Gemini. Kiểm tra mạng và thử lại.${detail}`);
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

  return parseBatch(payload, donor, config.topic);
}
