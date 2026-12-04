export class AudioEngine {
  private context: AudioContext | null = null;

  async playDonateTone(): Promise<void> {
    const AudioContextConstructor = window.AudioContext;
    if (!AudioContextConstructor) {
      throw new Error('Trình duyệt này không hỗ trợ Web Audio API.');
    }

    this.context ??= new AudioContextConstructor();
    if (this.context.state === 'suspended') {
      await this.context.resume();
    }

    const now = this.context.currentTime;
    this.playNote(880, now, 0.16, 0.13);
    this.playNote(1174.66, now + 0.12, 0.22, 0.1);
  }

  private playNote(frequency: number, startAt: number, duration: number, volume: number): void {
    if (!this.context) return;

    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(frequency, startAt);
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(volume, startAt + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
    oscillator.connect(gain);
    gain.connect(this.context.destination);
    oscillator.start(startAt);
    oscillator.stop(startAt + duration + 0.02);
  }
}
