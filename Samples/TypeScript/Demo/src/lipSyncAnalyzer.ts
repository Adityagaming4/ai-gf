export class LipSyncAnalyzer {
  private analyser: AnalyserNode;
  private dataArray: Uint8Array;
  private audioCtx: AudioContext;

  constructor(audioElem: HTMLAudioElement) {
   this.audioCtx = new AudioContext();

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
    return Math.min(Math.max(avg * 2, 0), 1); // Normalize between 0 and 1
  }
}
