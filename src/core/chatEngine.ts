import {
  CHAT_BATCH_SIZE,
  CHAT_REFILL_THRESHOLD,
  DONATE_PRESETS,
  REGULAR_DONORS,
} from '../config/presets';
import { generateChatBatch } from '../services/geminiService';
import type { ChatMessage, EngineState, EngineStats, GeneratedChatMessage, RegularDonor, StreamConfig } from '../types/chat';

export interface ChatEngineEvents {
  message: ChatMessage;
  system: string;
  statsUpdate: EngineStats;
  stateChange: EngineState;
}

type EventListener = (payload: unknown) => void;

export class ChatEngine {
  private readonly listeners = new Map<keyof ChatEngineEvents, Set<EventListener>>();
  private readonly buffer: ChatMessage[] = [];
  private previousBatchMessages: ChatMessage[] = [];
  private config: StreamConfig;
  private state: EngineState = 'IDLE';
  private totalRequests = 0;
  private batchesOnCurrentTopic = 0;
  private readonly batchesPerTopic = 2;
  private messagesUntilNextDonate = this.randomDonateInterval();
  private pendingDonateDonor: RegularDonor | null = null;
  private pendingDonateDelivery = false;
  private retryAttempt = 0;
  private retryTimer: number | null = null;
  private notice = '';
  private running = false;
  private isFetching = false;
  private requestController: AbortController | null = null;
  private timer: number | null = null;
  private generation = 0;
  private requestSequence = 0;
  private activeRequest = 0;
  private readonly onPageHide = (): void => this.stop();

  constructor(config: StreamConfig) {
    this.config = { ...config };
    window.addEventListener('pagehide', this.onPageHide, { once: true });
  }

  on<K extends keyof ChatEngineEvents>(event: K, listener: (payload: ChatEngineEvents[K]) => void): () => void {
    const listeners = this.listeners.get(event) ?? new Set<EventListener>();
    const wrapped: EventListener = (payload) => listener(payload as ChatEngineEvents[K]);
    listeners.add(wrapped);
    this.listeners.set(event, listeners);
    return () => listeners.delete(wrapped);
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    window.addEventListener('pagehide', this.onPageHide, { once: true });
    this.generation += 1;
    this.messagesUntilNextDonate = this.randomDonateInterval();
    this.pendingDonateDonor = null;
    this.pendingDonateDelivery = false;
    this.batchesOnCurrentTopic = 0;
    this.previousBatchMessages = [];
    this.retryAttempt = 0;
    this.notice = '';
    void this.loadBatch(this.generation);
  }

  stop(): void {
    this.running = false;
    this.generation += 1;
    this.activeRequest = ++this.requestSequence;
    this.isFetching = false;
    this.clearTimer();
    this.clearRetryTimer();
    this.requestController?.abort();
    this.requestController = null;
    this.buffer.length = 0;
    this.pendingDonateDonor = null;
    this.pendingDonateDelivery = false;
    this.notice = '';
    window.removeEventListener('pagehide', this.onPageHide);
    this.setState('IDLE');
    this.emit('statsUpdate', this.getStats());
  }

  updateConfig(update: Partial<StreamConfig>): void {
    const topicChanged = update.topic !== undefined && update.topic !== this.config.topic;
    this.config = { ...this.config, ...update };
    if (topicChanged) {
      this.batchesOnCurrentTopic = 0;
      this.previousBatchMessages = [];
    }
    if (!this.running) return;

    this.generation += 1;
    this.clearTimer();
    this.clearRetryTimer();
    this.requestController?.abort();
    this.requestController = null;
    this.activeRequest = ++this.requestSequence;
    this.isFetching = false;
    this.buffer.length = 0;
    this.pendingDonateDelivery = false;
    this.retryAttempt = 0;
    this.notice = '';
    if (!this.config.donationsEnabled) this.pendingDonateDonor = null;
    void this.loadBatch(this.generation);
  }

  async evolveTopic(): Promise<void> {
    if (!this.running) return;
    this.generation += 1;
    this.clearTimer();
    this.clearRetryTimer();
    this.requestController?.abort();
    this.requestController = null;
    this.activeRequest = ++this.requestSequence;
    this.isFetching = false;
    this.buffer.length = 0;
    this.pendingDonateDelivery = false;
    await this.loadBatch(this.generation, true);
  }

  getStats(): EngineStats {
    return {
      state: this.state,
      buffer: Math.min(this.buffer.length, CHAT_BATCH_SIZE),
      totalRequests: this.totalRequests,
      notice: this.notice,
    };
  }

  private async loadBatch(generation: number, forceEvolveTopic = false): Promise<void> {
    if (!this.running || this.isFetching || this.requestController || this.retryTimer !== null) return;
    const shouldEvolveTopic = forceEvolveTopic || this.batchesOnCurrentTopic >= this.batchesPerTopic;
    const isNewTopicStart = shouldEvolveTopic || this.batchesOnCurrentTopic === 0;
    const recentMessages = this.previousBatchMessages.slice(-5);
    const requestConfig = { ...this.config };
    const donor = this.getDonorForNextBatch();
    const donationPosition = donor
      ? Math.max(1, this.messagesUntilNextDonate - this.buffer.length)
      : 0;

    const controller = new AbortController();
    const requestId = ++this.requestSequence;
    this.activeRequest = requestId;
    this.isFetching = true;
    this.requestController = controller;
    this.totalRequests += 1;
    this.setState('FETCHING');
    this.emit('statsUpdate', this.getStats());

    try {
      const generated = await generateChatBatch(
        requestConfig,
        controller.signal,
        shouldEvolveTopic,
        isNewTopicStart,
        recentMessages,
        donor,
        donationPosition,
      );
      if (!this.running || generation !== this.generation) return;
      const messages = generated.messages.map((message) => this.toChatMessage(message));
      if (messages.length === 0) {
        this.setState(this.buffer.length > 0 ? 'STREAMING' : 'FETCHING');
        this.scheduleRetry('Gemini chỉ trả về tin nhắn trống sau khi làm sạch.', generation);
        return;
      }
      const nextTopic = generated.activeTopic.trim();
      const topicShifted = shouldEvolveTopic && generated.topicShifted && nextTopic.length > 0;
      if (topicShifted) {
        this.config = { ...this.config, topic: nextTopic };
        this.emit('system', `💬 Mạch trò chuyện chuyển dần sang: ${nextTopic}`);
      }
      if (topicShifted) {
        this.batchesOnCurrentTopic = 1;
      } else {
        this.batchesOnCurrentTopic += 1;
      }
      if (donor) {
        this.messagesUntilNextDonate = this.randomDonateInterval();
        this.pendingDonateDonor = null;
        this.pendingDonateDelivery = true;
      }
      this.retryAttempt = 0;
      this.notice = '';
      this.previousBatchMessages = messages;
      this.buffer.push(...messages);
      this.emit('statsUpdate', this.getStats());
      this.setState('STREAMING');
      if (this.timer === null) this.scheduleNext();
    } catch (error) {
      if (controller.signal.aborted || generation !== this.generation) return;
      console.error('[ChatEngine Error]:', error);
      const message = (error instanceof Error ? error.message : String(error))
        .replace(/\s+/g, ' ')
        .slice(0, 180);
      this.setState(this.buffer.length > 0 ? 'STREAMING' : 'FETCHING');
      this.scheduleRetry(message, generation);
    } finally {
      this.isFetching = false;
      if (this.requestController === controller) {
        this.requestController = null;
      } else if (requestId !== this.activeRequest && this.requestController !== null) {
        this.isFetching = true;
      }
      if (this.running && this.state === 'FETCHING' && this.buffer.length > 0) {
        this.setState('STREAMING');
      }
      this.emit('statsUpdate', this.getStats());
    }
  }

  private scheduleNext(): void {
    if (!this.running || this.timer !== null) return;
    if (this.buffer.length === 0) {
      if (!this.requestController) void this.loadBatch(this.generation);
      return;
    }

    const delay = this.nextDelay();
    this.timer = window.setTimeout(() => {
      this.timer = null;
      if (!this.running) return;

      const message = this.buffer.shift();
      if (message) {
        this.emit('message', message);
        if (this.pendingDonateDelivery && message.donate) {
          this.pendingDonateDelivery = false;
        } else if (!this.pendingDonateDelivery && this.config.donationsEnabled && this.messagesUntilNextDonate > 0) {
          this.messagesUntilNextDonate -= 1;
        }
      }
      this.emit('statsUpdate', this.getStats());

      if (this.buffer.length <= CHAT_REFILL_THRESHOLD && !this.requestController) {
        void this.loadBatch(this.generation);
      }
      this.scheduleNext();
    }, delay);
  }

  private nextDelay(): number {
    return 8_500 + Math.floor(Math.random() * 3_001);
  }

  private getDonorForNextBatch(): RegularDonor | null {
    if (!this.config.donationsEnabled) {
      this.pendingDonateDonor = null;
      return null;
    }

    if (!this.pendingDonateDonor && this.messagesUntilNextDonate <= CHAT_BATCH_SIZE) {
      const index = Math.floor(Math.random() * REGULAR_DONORS.length);
      this.pendingDonateDonor = REGULAR_DONORS[index];
    }

    return this.pendingDonateDonor;
  }

  private scheduleRetry(errorMessage: string, generation: number): void {
    this.retryAttempt += 1;
    const delaySeconds = Math.min(this.retryAttempt, 3) * 5;
    this.notice = `API tạm thời gặp lỗi. ${errorMessage} Thử lại sau ${delaySeconds} giây.`;
    this.emit('statsUpdate', this.getStats());
    this.retryTimer = window.setTimeout(() => {
      this.retryTimer = null;
      if (!this.running || generation !== this.generation) return;
      this.notice = `Đang thử kết nối lại với Gemini... (Lỗi trước: ${errorMessage})`;
      this.emit('statsUpdate', this.getStats());
      void this.loadBatch(generation);
    }, delaySeconds * 1000);
  }

  private randomDonateInterval(): number {
    return Math.floor(Math.random() * 101) + 200;
  }

  private toChatMessage(message: GeneratedChatMessage): ChatMessage {
    const amount = Number(message.amount);
    const donatePreset = message.isDonate
      ? DONATE_PRESETS.find((preset) => preset.amount === amount)
      : undefined;
    if (message.isDonate && !donatePreset) {
      throw new Error(`Gemini trả về số tiền Donate không hợp lệ: ${message.amount}`);
    }
    const donate = this.config.donationsEnabled && message.isDonate && donatePreset
      ? { amount: donatePreset.amount, tier: donatePreset.tier }
      : undefined;

    return {
      id: crypto.randomUUID(),
      username: message.user,
      color: message.color,
      text: message.msg,
      timestamp: Date.now(),
      ...(message.replyTo ? { replyTo: message.replyTo } : {}),
      ...(donate ? { donate } : {}),
    };
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private clearRetryTimer(): void {
    if (this.retryTimer !== null) {
      window.clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }

  private setState(state: EngineState): void {
    if (this.state === state) return;
    this.state = state;
    this.emit('stateChange', state);
    this.emit('statsUpdate', this.getStats());
  }

  private emit<K extends keyof ChatEngineEvents>(event: K, payload: ChatEngineEvents[K]): void {
    this.listeners.get(event)?.forEach((listener) => listener(payload));
  }
}
