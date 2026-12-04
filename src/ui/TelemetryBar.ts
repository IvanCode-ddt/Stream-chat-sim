import { CHAT_BATCH_SIZE } from '../config/presets';
import type { EngineStats } from '../types/chat';

export class TelemetryBar {
  private readonly root: HTMLElement;

  constructor(root: HTMLElement) {
    this.root = root;
    this.root.innerHTML = `
      <div class="telemetry">
        <div class="telemetry-item telemetry-engine">
          <span class="telemetry-label">ENGINE</span>
          <span class="telemetry-state" data-state="IDLE"><i></i><b>IDLE</b></span>
        </div>
        <span class="telemetry-divider"></span>
        <div class="telemetry-item"><span class="telemetry-label">BUFFER</span><strong><span data-buffer>0</span><small> / ${CHAT_BATCH_SIZE}</small></strong></div>
        <span class="telemetry-divider"></span>
        <div class="telemetry-item"><span class="telemetry-label">API REQUESTS</span><strong data-requests>0</strong></div>
        <div class="telemetry-notice" data-engine-notice role="status" aria-live="polite"></div>
        <div class="telemetry-footnote"><span class="pulse-dot"></span> LIVE TELEMETRY</div>
      </div>
    `;
  }

  update(stats: EngineStats): void {
    const state = this.root.querySelector<HTMLElement>('.telemetry-state');
    const buffer = this.root.querySelector<HTMLElement>('[data-buffer]');
    const requests = this.root.querySelector<HTMLElement>('[data-requests]');
    const notice = this.root.querySelector<HTMLElement>('[data-engine-notice]');
    if (state) {
      state.dataset.state = stats.state;
      const label = state.querySelector('b');
      if (label) label.textContent = stats.state;
    }
    if (buffer) buffer.textContent = String(stats.buffer);
    if (requests) requests.textContent = String(stats.totalRequests);
    if (notice) {
      notice.textContent = stats.notice;
      notice.title = stats.notice;
      notice.setAttribute('aria-label', stats.notice);
      notice.hidden = !stats.notice;
    }
  }
}
