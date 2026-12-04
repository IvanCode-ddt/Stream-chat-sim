import { MAX_VISIBLE_MESSAGES } from '../config/presets';
import type { ChatMessage } from '../types/chat';

export class ChatFeed {
  private readonly root: HTMLElement;
  private readonly onDonate: () => void;

  constructor(root: HTMLElement, onDonate: () => void) {
    this.root = root;
    this.onDonate = onDonate;
    this.showWelcome();
  }

  addMessage(message: ChatMessage): void {
    const row = document.createElement('article');
    row.className = message.donate ? `chat-message donate-message donate-${message.donate.tier}` : 'chat-message';
    row.dataset.messageId = message.id;

    const meta = document.createElement('div');
    meta.className = 'message-meta';
    const username = document.createElement('strong');
    username.className = 'message-username';
    username.style.color = message.color;
    username.textContent = message.username;

    const time = document.createElement('time');
    time.dateTime = new Date(message.timestamp).toISOString();
    time.textContent = new Date(message.timestamp).toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
    });

    if (message.donate) {
      const amount = document.createElement('span');
      amount.className = 'donate-amount';
      amount.textContent = `${message.donate.amount.toLocaleString('vi-VN')}đ`;
      meta.append(username, time, amount);
      const body = document.createElement('p');
      body.className = 'donate-body';
      this.appendMessageText(body, message.text, message.replyTo);
      row.append(meta, body);
      this.onDonate();
    } else {
      const body = document.createElement('p');
      body.className = 'message-body';
      this.appendMessageText(body, message.text, message.replyTo);
      meta.append(username, time);
      row.append(meta, body);
    }

    this.root.append(row);
    this.trimOldMessages();
  }

  addSystemMessage(text: string): void {
    const node = document.createElement('div');
    node.className = 'system-message';
    node.innerHTML = `<span aria-hidden="true">✦</span> `;
    node.append(document.createTextNode(text));
    this.root.append(node);
    this.trimOldMessages();
  }

  clear(): void {
    this.root.replaceChildren();
  }

  private showWelcome(): void {
    const welcome = document.createElement('div');
    welcome.className = 'chat-welcome';
    welcome.innerHTML = '<span class="welcome-sparkle">✦</span><strong>Khung chat đã sẵn sàng</strong><span>Chọn chủ đề và bấm Bắt đầu mô phỏng để xem cộng đồng trò chuyện.</span>';
    this.root.replaceChildren(welcome);
  }

  private appendMessageText(element: HTMLElement, text: string, replyTo?: string): void {
    let content = text;
    if (
      replyTo &&
      !content.trimStart().toLocaleLowerCase().startsWith(`@${replyTo}`.toLocaleLowerCase())
    ) {
      content = `@${replyTo} ${content}`;
    }

    const mentionPattern = /@[\p{L}\p{N}_.-]+/gu;
    let lastIndex = 0;
    for (const match of content.matchAll(mentionPattern)) {
      const index = match.index;
      if (index > lastIndex) {
        element.append(document.createTextNode(content.slice(lastIndex, index)));
      }

      const mention = document.createElement('span');
      mention.className = 'chat-mention';
      mention.textContent = match[0];
      element.append(mention);
      lastIndex = index + match[0].length;
    }

    if (lastIndex < content.length) {
      element.append(document.createTextNode(content.slice(lastIndex)));
    }
  }

  private trimOldMessages(): void {
    const visibleMessages = Array.from(this.root.children).filter(
      (element) => !element.classList.contains('message-removing'),
    );
    while (visibleMessages.length > MAX_VISIBLE_MESSAGES) {
      const oldest = visibleMessages.shift();
      if (!oldest) return;
      oldest.classList.add('message-removing');
      window.setTimeout(() => oldest.remove(), 180);
    }
  }
}
