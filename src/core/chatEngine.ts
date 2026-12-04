import { CHAT_BATCH_SIZE, CHAT_REFILL_THRESHOLD, DONATE_PRESETS } from '../config/presets';
import { generateChatBatch } from '../services/geminiService';
import type { ChatMessage, EngineState, EngineStats, GeneratedChatMessage, StreamConfig } from '../types/chat';

export interface ChatEngineEvents {
  message: ChatMessage;
  system: string;
  statsUpdate: EngineStats;
  stateChange: EngineState;
  error: string;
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
  private running = false;
  private requestController: AbortController | null = null;
  private timer: number | null = null;
  private generation = 0;

  constructor(config: StreamConfig) {
    this.config = { ...config };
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
    this.generation += 1;
    void this.loadBatch(this.generation);
  }

  stop(): void {
    this.running = false;
    this.generation += 1;
    this.clearTimer();
    this.requestController?.abort();
    this.requestController = null;
    this.buffer.length = 0;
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
    this.requestController?.abort();
    this.requestController = null;
    this.buffer.length = 0;
    void this.loadBatch(this.generation);
  }

  async evolveTopic(): Promise<void> {
    if (!this.running) return;
    this.generation += 1;
    this.clearTimer();
    this.requestController?.abort();
    this.requestController = null;
    this.buffer.length = 0;
    await this.loadBatch(this.generation, true);
  }

  getStats(): EngineStats {
    return {
      state: this.state,
      buffer: Math.min(this.buffer.length, CHAT_BATCH_SIZE),
      totalRequests: this.totalRequests,
    };
  }

  private async loadBatch(generation: number, forceEvolveTopic = false): Promise<void> {
    if (!this.running || this.requestController) return;
    const shouldEvolveTopic = forceEvolveTopic || this.batchesOnCurrentTopic >= 2;
    const recentMessages = this.previousBatchMessages.slice(-5);
    const requestConfig = { ...this.config };

    const controller = new AbortController();
    this.requestController = controller;
    this.totalRequests += 1;
    this.setState('FETCHING');
    this.emit('statsUpdate', this.getStats());

    try {
      const generated = await generateChatBatch(
        requestConfig,
        controller.signal,
        shouldEvolveTopic,
        recentMessages,
      );
      if (!this.running || generation !== this.generation) return;
      const messages = generated.messages.map((message) => this.toChatMessage(message));
      const nextTopic = generated.activeTopic.trim();
      const topicShifted = shouldEvolveTopic && generated.topicShifted && nextTopic.length > 0;
      if (topicShifted) {
        this.config = { ...this.config, topic: nextTopic };
        this.emit('system', `💬 Mạch trò chuyện chuyển dần sang: ${nextTopic}`);
      }
      this.batchesOnCurrentTopic = shouldEvolveTopic || topicShifted
        ? 1
        : this.batchesOnCurrentTopic + 1;
      this.previousBatchMessages = messages;
      this.buffer.push(...messages);
      this.emit('statsUpdate', this.getStats());
      this.setState('STREAMING');
      if (this.timer === null) this.scheduleNext();
    } catch (error) {
      if (controller.signal.aborted || generation !== this.generation) return;
      const message = error instanceof Error ? error.message : 'Đã xảy ra lỗi khi tạo chat.';
      this.running = false;
      this.clearTimer();
      this.buffer.length = 0;
      this.setState('IDLE');
      this.emit('error', message);
    } finally {
      if (this.requestController === controller) {
        this.requestController = null;
        if (this.running && this.state === 'FETCHING') {
          this.setState(this.buffer.length > 0 ? 'STREAMING' : 'IDLE');
        }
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
      if (message) this.emit('message', message);
      this.emit('statsUpdate', this.getStats());

      if (this.buffer.length <= CHAT_REFILL_THRESHOLD && !this.requestController) {
        void this.loadBatch(this.generation);
      }
      this.scheduleNext();
    }, delay);
  }

  private nextDelay(): number {
    return 16_000 + Math.floor(Math.random() * 8_001);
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
