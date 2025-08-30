import { LipSyncAnalyzer } from './lipSyncAnalyzer';

export let currentLipSyncAnalyzer: LipSyncAnalyzer | null = null;

export class ElevenLabsVoiceSynthesis {
  private voiceId: string = 'eVItLK1UvXctxuaRV2Oq'; // Sexy Female Villain Voice

  public async speakText(text: string): Promise<void> {
    const apiKey = import.meta.env.VITE_ELEVENLABS_API_KEY;

    if (!apiKey) {
      console.warn('No ElevenLabs API key found, falling back to Web Speech API');
      return this.fallbackToWebSpeech(text);
    }

    try {
      console.log('🎭 Using ElevenLabs: Sexy Female Villain Voice...');

      const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${this.voiceId}`, {
        method: 'POST',
        headers: {
          'Accept': 'audio/mpeg',
          'Content-Type': 'application/json',
          'xi-api-key': apiKey,
        },
        body: JSON.stringify({
          text: text,
          model_id: 'eleven_flash_v2_5',
          voice_settings: {
            stability: 0.6,
            similarity_boost: 0.8,
            style: 0.85,
            use_speaker_boost: true,
          },
        }),
      });

      if (!response.ok) {
        throw new Error(`ElevenLabs API error: ${response.status}`);
      }

      const audioBlob = await response.blob();
      const audioUrl = URL.createObjectURL(audioBlob);

      const audio = new Audio(audioUrl);

      // Create and expose LipSyncAnalyzer for this audio element
      currentLipSyncAnalyzer = new LipSyncAnalyzer(audio);

      return new Promise((resolve, reject) => {
        audio.onended = () => {
          URL.revokeObjectURL(audioUrl);
          currentLipSyncAnalyzer = null;
          console.log('✅ ElevenLabs villain voice completed');
          resolve();
        };

        audio.onerror = (error) => {
          URL.revokeObjectURL(audioUrl);
          currentLipSyncAnalyzer = null;
          reject(error);
        };

        audio.play();
        console.log('🎤 Playing ElevenLabs seductive villain voice...');
      });
    } catch (error) {
      console.error('ElevenLabs TTS error:', error);
      return this.fallbackToWebSpeech(text);
    }
  }

  private async fallbackToWebSpeech(text: string): Promise<void> {
    return new Promise((resolve) => {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.pitch = 1.1;
      utterance.rate = 0.9;
      utterance.volume = 0.9;
      utterance.onend = () => resolve();
      utterance.onerror = () => resolve();

      console.log('🎤 Using Web Speech API fallback with villain settings');
      speechSynthesis.speak(utterance);
    });
  }

  public testVoice(): void {
    console.log('🧪 Testing Sexy Female Villain voice...');
    this.speakText('Hello there, darling... I am your AI VTuber. How absolutely... delicious.');
  }
}
