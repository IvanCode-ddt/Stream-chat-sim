import { CHAT_BATCH_SIZE, STREAM_TOPICS } from '../config/presets';
import type { StreamConfig } from '../types/chat';

export interface ControlPanelHandlers {
  onStart: () => void;
  onStop: () => void;
  onEvolveTopic: () => Promise<void>;
  onTopicChange: (topic: string) => void;
  onDonationsChange: (enabled: boolean) => void;
}

export class ControlPanel {
  private readonly root: HTMLElement;
  private readonly handlers: ControlPanelHandlers;
  private running = false;
  private readonly topicSelect: HTMLSelectElement;
  private readonly customTopic: HTMLInputElement;
  private readonly donateToggle: HTMLInputElement;
  private readonly startButton: HTMLButtonElement;
  private readonly evolveTopicButton: HTMLButtonElement;
  private activeTopic: string;

  constructor(root: HTMLElement, handlers: ControlPanelHandlers) {
    this.root = root;
    this.handlers = handlers;
    const options = STREAM_TOPICS.map(
      (topic) => `<option value="${topic.id}">${topic.icon} &nbsp; ${topic.label}</option>`,
    ).join('');
    this.root.innerHTML = `
      <section class="control-card">
        <div class="card-heading"><div><span class="section-kicker">CONTROL DECK</span><h2>Thiết lập stream</h2></div><span class="settings-glyph" aria-hidden="true">✳</span></div>

        <details class="topic-customization">
          <summary>Tùy chỉnh chủ đề mở đầu (Tùy chọn)<span aria-hidden="true">⌄</span></summary>
          <div class="topic-customization-body">
            <label class="field-label" for="stream-topic">CHỌN CHỦ ĐỀ</label>
            <select id="stream-topic" class="topic-select">${options}</select>
            <div class="custom-topic-row">
              <input id="custom-topic" type="text" maxlength="160" placeholder="Hoặc nhập chủ đề riêng..." aria-label="Chủ đề tùy chỉnh" />
              <button type="button" class="apply-topic" aria-label="Áp dụng chủ đề tùy chỉnh">↵</button>
            </div>
          </div>
        </details>

        <div class="section-divider compact"></div>
        <div class="toggle-row donate-toggle-row">
          <div><strong>Donate ảo <span class="new-tag">LIVE</span></strong><span>Tin nhắn tặng tiền &amp; âm thanh</span></div>
          <label class="switch" aria-label="Bật donate ảo"><input id="donate-toggle" type="checkbox" checked /><span></span></label>
        </div>

        <div class="control-actions">
          <button type="button" class="evolve-topic-button" hidden><span aria-hidden="true">↗</span> Lái sang chuyện khác</button>
          <button type="button" class="start-button"><span class="button-icon">▶</span><span class="button-label">Bắt đầu mô phỏng</span></button>
        </div>
        <p class="start-hint"><span class="keyboard-hint">${CHAT_BATCH_SIZE}</span> tin nhắn mỗi lần gọi API</p>
      </section>
    `;

    this.topicSelect = this.requiredElement<HTMLSelectElement>('#stream-topic');
    this.customTopic = this.requiredElement<HTMLInputElement>('#custom-topic');
    this.donateToggle = this.requiredElement<HTMLInputElement>('#donate-toggle');
    this.startButton = this.requiredElement<HTMLButtonElement>('.start-button');
    this.evolveTopicButton = this.requiredElement<HTMLButtonElement>('.evolve-topic-button');
    this.activeTopic = this.selectedTopicPrompt();

    this.topicSelect.addEventListener('change', () => {
      this.customTopic.value = '';
      this.activeTopic = this.selectedTopicPrompt();
      this.handlers.onTopicChange(this.activeTopic);
    });
    this.root.querySelector<HTMLButtonElement>('.apply-topic')?.addEventListener('click', () => this.applyCustomTopic());
    this.customTopic.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') this.applyCustomTopic();
    });
    this.donateToggle.addEventListener('change', () => this.handlers.onDonationsChange(this.donateToggle.checked));
    this.evolveTopicButton.addEventListener('click', () => {
      void this.evolveTopic();
    });
    this.startButton.addEventListener('click', () => {
      if (this.running) {
        this.handlers.onStop();
        return;
      }
      this.handlers.onStart();
    });
  }

  getConfig(): StreamConfig {
    return {
      topic: this.activeTopic,
      donationsEnabled: this.donateToggle.checked,
    };
  }

  setRunning(running: boolean): void {
    this.running = running;
    this.startButton.classList.toggle('is-running', running);
    const icon = this.startButton.querySelector<HTMLElement>('.button-icon');
    const label = this.startButton.querySelector<HTMLElement>('.button-label');
    if (icon) icon.textContent = running ? '■' : '▶';
    if (label) label.textContent = running ? 'Kết thúc mô phỏng' : 'Bắt đầu mô phỏng';
    this.evolveTopicButton.hidden = !running;
    this.evolveTopicButton.disabled = !running;
  }

  private applyCustomTopic(): void {
    const topic = this.customTopic.value.trim();
    if (!topic) return;
    this.topicSelect.value = STREAM_TOPICS[0].id;
    this.activeTopic = topic;
    this.handlers.onTopicChange(this.activeTopic);
  }

  private selectedTopicPrompt(): string {
    const topic = STREAM_TOPICS.find((preset) => preset.id === this.topicSelect.value) ?? STREAM_TOPICS[0];
    return `${topic.label}. ${topic.prompt}`;
  }

  private async evolveTopic(): Promise<void> {
    this.evolveTopicButton.disabled = true;
    this.evolveTopicButton.textContent = 'Đang chuyển chủ đề...';
    try {
      await this.handlers.onEvolveTopic();
    } finally {
      this.evolveTopicButton.innerHTML = '<span aria-hidden="true">↗</span> Lái sang chuyện khác';
      this.evolveTopicButton.disabled = !this.running;
    }
  }

  private requiredElement<T extends HTMLElement>(selector: string): T {
    const element = this.root.querySelector<T>(selector);
    if (!element) throw new Error(`ControlPanel is missing required element: ${selector}`);
    return element;
  }
}
