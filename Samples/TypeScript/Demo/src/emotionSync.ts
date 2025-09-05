import { EmotionResult } from './emotionAnalyzer';

/**
 * Defines the action to be taken for a detected emotion.
 * Instead of individual parameters, we now point to pre-made expression and motion files.
 */
export interface EmotionAction {
  expressionFile: string; // File path for the .exp3.json file
  idleMotionFile: string;   // File path for the idle .motion3.json file
}

export class EmotionSync {
  private currentEmotion = 'neutral';
  private EMOTION_TO_FILE_MAP: Map<string, EmotionAction>;

  constructor() {
    // This map links the emotion keyword from EmotionAnalyzer to the corresponding files
    // for the March7th model.
    this.EMOTION_TO_FILE_MAP = new Map([
      [
        'neutral',
        {
          expressionFile: '', // No expression for neutral
          idleMotionFile: '' // Use default idle motion
        }
      ],
      [
        'happy',
        {
          expressionFile: 'exp/o8.exp3.json', // 星星 (Stars)
          idleMotionFile: ''
        }
      ],
      [
        'sad',
        {
          expressionFile: 'exp/o6.exp3.json', // 哭 (Crying)
          idleMotionFile: ''
        }
      ],
      [
        'angry',
        {
          expressionFile: 'exp/o5.exp3.json', // 黑脸 (Angry face)
          idleMotionFile: ''
        }
      ],
      [
        'frenzy',
        {
          // Using stars for excitement/frenzy
          expressionFile: 'exp/o8.exp3.json', // 星星 (Stars)
          idleMotionFile: ''
        }
      ],
      [
        'surprised',
        {
          // Using facepalm for surprise/shock
          expressionFile: 'exp/o1.exp3.json', // 捂脸 (Facepalm)
          idleMotionFile: ''
        }
      ],
      [
        'crying',
        {
          expressionFile: 'exp/o6.exp3.json', // 哭 (Crying)
          idleMotionFile: ''
        }
      ],
      [
        'shy',
        {
          expressionFile: 'exp/o4.exp3.json', // 脸红 (Blushing)
          idleMotionFile: ''
        }
      ],
      [
        'darkAngry',
        {
          // Re-using angry
          expressionFile: 'exp/o5.exp3.json', // 黑脸 (Angry face)
          idleMotionFile: ''
        }
      ],
      [
        'dramatic',
        {
          // Using sweating for dramatic/nervousness
          expressionFile: 'exp/o7.exp3.json', // 流汗 (Sweating)
          idleMotionFile: ''
        }
      ]
    ]);

    console.log('🎭 [EmotionSync] Initialized with new file-based emotion mapping:', Array.from(this.EMOTION_TO_FILE_MAP.keys()));
  }

  /**
   * Takes an emotion analysis result and returns the corresponding action (file paths).
   * @param emotionResult The result from EmotionAnalyzer.
   * @returns The EmotionAction containing file paths, or null if no mapping exists.
   */
  public getEmotionAction(emotionResult: EmotionResult): EmotionAction | null {
    if (emotionResult.confidence < 0.3) {
      return null;
    }

    const action = this.EMOTION_TO_FILE_MAP.get(emotionResult.emotion);

    if (!action) {
      console.warn(`❌ [EmotionSync] No file mapping found for emotion: ${emotionResult.emotion}`);
      return null;
    }

    console.log(`✅ [EmotionSync] Found action for ${emotionResult.emotion}:`, action);
    this.currentEmotion = emotionResult.emotion;
    return action;
  }

  /**
   * Returns the action for resetting the model to a neutral state.
   */
  public getNeutralAction(): EmotionAction {
      return this.EMOTION_TO_FILE_MAP.get('neutral');
  }

  public getCurrentEmotion(): string {
    return this.currentEmotion;
  }
}
