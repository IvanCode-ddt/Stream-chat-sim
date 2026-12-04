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
  donate?: DonateInfo;
}

export interface StreamConfig {
  topic: string;
  randomTopic: boolean;
  donationsEnabled: boolean;
}

export type EngineState = 'IDLE' | 'FETCHING' | 'STREAMING';

export interface EngineStats {
  state: EngineState;
  buffer: number;
  totalRequests: number;
}

export interface ViewerPersona {
  username: string;
  color: string;
  style: string;
}

export interface GeneratedChatMessage {
  username: string;
  color: string;
  text: string;
  isDonate: boolean;
  donateAmount: number;
}
