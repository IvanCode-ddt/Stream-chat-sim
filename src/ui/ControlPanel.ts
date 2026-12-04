import { STREAM_TOPICS } from '../config/presets';
import type { StreamConfig } from '../types/chat';

export interface ControlPanelHandlers {
  onStart: () => void;
  onStop: () => void;
  onTopicChange: (topic: string) => void;
  onRandomChange: (enabled: boolean) => void;
  onDonationsChange: (enabled: boolean) => void;
}

export class ControlPanel {
  private readonly root: HTMLElement;
  private readonly handlers: ControlPanelHandlers;
  private running = false;
  private readonly topicSelect: HTMLSelectElement;
  private readonly customTopic: HTMLInputElement;
  private readonly randomToggle: HTMLInputElement;
  private readonly donateToggle: HTMLInputElement;
  private readonly startButton: HTMLButtonElement;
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

        <div class="section-divider"></div>
        <div class="field-row"><label class="field-label" for="stream-topic">CHỦ ĐỀ LIVESTREAM</label><span class="field-count">06 PRESETS</span></div>
        <select id="stream-topic" class="topic-select">${options}</select>
        <div class="custom-topic-row">
          <input id="custom-topic" type="text" maxlength="160" placeholder="Hoặc nhập chủ đề riêng..." aria-label="Chủ đề tùy chỉnh" />
          <button type="button" class="apply-topic" aria-label="Áp dụng chủ đề tùy chỉnh">↵</button>
        </div>

        <div class="section-divider compact"></div>
        <div class="toggle-row">
          <div><strong>Chủ đề ngẫu nhiên</strong><span>Mỗi lô chat đổi một bối cảnh</span></div>
          <label class="switch" aria-label="Bật chủ đề ngẫu nhiên"><input id="random-toggle" type="checkbox" /><span></span></label>
        </div>
        <div class="toggle-row donate-toggle-row">
          <div><strong>Donate ảo <span class="new-tag">LIVE</span></strong><span>Tin nhắn tặng tiền &amp; âm thanh</span></div>
          <label class="switch" aria-label="Bật donate ảo"><input id="donate-toggle" type="checkbox" checked /><span></span></label>
        </div>

        <button type="button" class="start-button"><span class="button-icon">▶</span><span class="button-label">Bắt đầu mô phỏng</span></button>
        <p class="start-hint"><span class="keyboard-hint">40</span> tin nhắn mỗi lần gọi API</p>
      </section>
    `;

    this.topicSelect = this.requiredElement<HTMLSelectElement>('#stream-topic');
    this.customTopic = this.requiredElement<HTMLInputElement>('#custom-topic');
    this.randomToggle = this.requiredElement<HTMLInputElement>('#random-toggle');
    this.donateToggle = this.requiredElement<HTMLInputElement>('#donate-toggle');
    this.startButton = this.requiredElement<HTMLButtonElement>('.start-button');
    this.activeTopic = this.selectedTopicLabel();

    this.topicSelect.addEventListener('change', () => {
      if (this.randomToggle.checked) return;
      this.customTopic.value = '';
      this.activeTopic = this.selectedTopicLabel();
      this.handlers.onTopicChange(this.activeTopic);
    });
    this.root.querySelector<HTMLButtonElement>('.apply-topic')?.addEventListener('click', () => this.applyCustomTopic());
    this.customTopic.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') this.applyCustomTopic();
    });
    this.randomToggle.addEventListener('change', () => {
      this.updateTopicControls();
      this.handlers.onRandomChange(this.randomToggle.checked);
    });
    this.donateToggle.addEventListener('change', () => this.handlers.onDonationsChange(this.donateToggle.checked));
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
      randomTopic: this.randomToggle.checked,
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
    this.updateTopicControls();
  }

  private applyCustomTopic(): void {
    const topic = this.customTopic.value.trim();
    if (!topic) return;
    this.topicSelect.value = STREAM_TOPICS[0].id;
    this.activeTopic = topic;
    this.handlers.onTopicChange(this.activeTopic);
  }

  private selectedTopicLabel(): string {
    return STREAM_TOPICS.find((topic) => topic.id === this.topicSelect.value)?.label ?? STREAM_TOPICS[0].label;
  }

  private updateTopicControls(): void {
    const random = this.randomToggle.checked;
    this.topicSelect.disabled = random;
    this.customTopic.disabled = random;
    const apply = this.root.querySelector<HTMLButtonElement>('.apply-topic');
    if (apply) apply.disabled = random;
  }

  private requiredElement<T extends HTMLElement>(selector: string): T {
    const element = this.root.querySelector<T>(selector);
    if (!element) throw new Error(`ControlPanel is missing required element: ${selector}`);
    return element;
  }
}
