export type DonateTier = 'blue' | 'teal' | 'yellow' | 'orange' | 'pink';

export interface DonateInfo {
  amount: number;
  tier: DonateTier;
}

export interface ChatMessage {
  id: string;
  username: string;
  color: string;
  text: string;
  timestamp: number;
  replyTo?: string;
  donate?: DonateInfo;
}

export interface StreamConfig {
  topic: string;
  donationsEnabled: boolean;
}

export interface RegularDonor {
  username: string;
  color: string;
  biography: string;
}

export type EngineState = 'IDLE' | 'FETCHING' | 'STREAMING';

export interface EngineStats {
  state: EngineState;
  buffer: number;
  totalRequests: number;
  notice: string;
}

export interface ViewerPersona {
  username: string;
  color: string;
  style: string;
}

export interface GeneratedChatMessage {
  user: string;
  msg: string;
  color: string;
  replyTo: string;
  isDonate: boolean;
  amount: string;
}

export interface GeneratedChatBatch {
  activeTopic: string;
  topicShifted: boolean;
  messages: GeneratedChatMessage[];
}
