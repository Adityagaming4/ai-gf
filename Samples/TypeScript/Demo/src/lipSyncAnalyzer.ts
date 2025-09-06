export class LipSyncAnalyzer {
  private analyser: AnalyserNode;
  private dataArray: Uint8Array;
  private audioCtx: AudioContext;

  constructor(audioElem: HTMLAudioElement) {
    this.audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const source = this.audioCtx.createMediaElementSource(audioElem);
    this.analyser = this.audioCtx.createAnalyser();
    source.connect(this.analyser);
    this.analyser.connect(this.audioCtx.destination);
    this.analyser.fftSize = 2048;
    this.dataArray = new Uint8Array(this.analyser.frequencyBinCount);
  }

  public getVolume(): number {
    this.analyser.getByteTimeDomainData(this.dataArray);
    
    const avg = this.dataArray.reduce((sum, val) => sum + Math.abs(val - 128), 0) / this.dataArray.length / 128;
    
    // Simple threshold-based approach
    let result = avg * 1.7; // Moderate amplification
    
    // Apply thresholds for better mouth behavior
    if (result < 0.05) result = 0; // Ensure mouth closes completely during silence
    if (result > 0.9) result = 0.9; // Prevent mouth from getting stuck fully open
    
    return Math.min(Math.max(result, 0), 1);
  }

  // Add this dummy method to prevent build errors
  public getMouthWidth(): number {
    return 0; // Simple analyzer doesn't support mouth width
  }
}
