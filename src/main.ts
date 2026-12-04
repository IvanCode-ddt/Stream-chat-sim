import { AudioEngine } from './core/audioEngine';
import { ChatEngine } from './core/chatEngine';
import { ChatFeed } from './ui/ChatFeed';
import { ControlPanel } from './ui/ControlPanel';
import { TelemetryBar } from './ui/TelemetryBar';
import './styles.css';

const controlRoot = document.querySelector<HTMLElement>('#control-panel');
const feedRoot = document.querySelector<HTMLElement>('#chat-feed');
const telemetryRoot = document.querySelector<HTMLElement>('#telemetry-bar');
const notice = document.querySelector<HTMLElement>('#app-notice');
const statusText = document.querySelector<HTMLElement>('#chat-status-text');
const viewerCount = document.querySelector<HTMLElement>('#viewer-count');

if (!controlRoot || !feedRoot || !telemetryRoot || !notice || !statusText || !viewerCount) {
  throw new Error('Không tìm thấy các vùng giao diện bắt buộc.');
}

const chatFeedRoot = feedRoot;
const telemetryBarRoot = telemetryRoot;
const appNotice = notice;
const chatStatusText = statusText;
const streamViewerCount = viewerCount;
const audio = new AudioEngine();
const chatFeed = new ChatFeed(chatFeedRoot, () => {
  void audio.playDonateTone().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : 'Không thể phát âm thanh donate.';
    showNotice(message, true);
  });
});
const telemetry = new TelemetryBar(telemetryBarRoot);
let engine: ChatEngine | null = null;
let noticeTimer: number | null = null;

const controls = new ControlPanel(controlRoot, {
  onStart: () => {
    const config = controls.getConfig();
    chatFeed.clear();
    engine?.updateConfig(config);
    controls.setRunning(true);
    chatStatusText.textContent = 'Đang kết nối';
    engine?.start();
  },
  onStop: () => {
    engine?.stop();
    controls.setRunning(false);
    chatStatusText.textContent = 'Đã kết thúc';
    updateViewerCount(0);
    chatFeed.addSystemMessage('Mô phỏng đã kết thúc.');
  },
  onTopicChange: (topic) => engine?.updateConfig({ topic }),
  onRandomChange: (randomTopic) => engine?.updateConfig({ randomTopic }),
  onDonationsChange: (donationsEnabled) => engine?.updateConfig({ donationsEnabled }),
});

engine = new ChatEngine(controls.getConfig());
engine.on('message', (message) => {
  chatFeed.addMessage(message);
  updateViewerCount();
});
engine.on('system', (message) => chatFeed.addSystemMessage(message));
engine.on('statsUpdate', (stats) => telemetry.update(stats));
engine.on('stateChange', (state) => {
  chatStatusText.textContent = state === 'IDLE' ? 'Sẵn sàng' : state === 'FETCHING' ? 'Đang tạo chat' : 'Đang phát';
  controls.setRunning(state !== 'IDLE');
  if (state === 'IDLE') updateViewerCount(0);
});
engine.on('error', (message) => {
  showNotice(message, true);
  controls.setRunning(false);
  chatStatusText.textContent = 'Có lỗi';
});

function updateViewerCount(count?: number): void {
  if (typeof count === 'number') {
    streamViewerCount.textContent = String(count);
    return;
  }
  const baseline = 42 + (chatFeedRoot.children.length % 119);
  streamViewerCount.textContent = String(baseline);
}

function showNotice(message: string, isError: boolean): void {
  appNotice.textContent = message;
  appNotice.classList.toggle('is-error', isError);
  appNotice.hidden = false;
  if (noticeTimer !== null) window.clearTimeout(noticeTimer);
  noticeTimer = window.setTimeout(() => {
    appNotice.hidden = true;
    noticeTimer = null;
  }, 6500);
}

telemetry.update({ state: 'IDLE', buffer: 0, totalRequests: 0 });
