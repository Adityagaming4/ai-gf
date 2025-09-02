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
    // provided by the user for the Lisette model.
    this.EMOTION_TO_FILE_MAP = new Map([
      [
        'neutral', {
          expressionFile: '', // No expression for neutral
          idleMotionFile: 'Animations/breathing.motion3.json'
        }
      ],
      [
        'happy', { // Using 'shy' as a proxy for happy as no direct happy anim was listed
          expressionFile: 'Expressions/shy.exp3.json',
          idleMotionFile: 'Animations/shy_idle.motion3.json'
        }
      ],
      [
        'sad', {
          expressionFile: 'Expressions/sad.exp3.json',
          idleMotionFile: 'Animations/sad_idle.motion3.json'
        }
      ],
      [
        'angry', {
          expressionFile: 'Expressions/angry.exp3.json',
          idleMotionFile: 'Animations/angry_idle.motion3.json'
        }
      ],
      [
        'frenzy', {
          expressionFile: 'Expressions/frenzy.exp3.json',
          idleMotionFile: 'Animations/frenzy_idle.motion3.json'
        }
      ],
      [
        'surprised', { // No specific idle animation for surprised, using breathing
          expressionFile: 'Expressions/sans_eye_glow.exp3.json', // Using sans eye for surprise
          idleMotionFile: 'Animations/breathing.motion3.json'
        }
      ],
      [
        'crying', {
          expressionFile: 'Expressions/tear.exp3.json',
          idleMotionFile: 'Animations/sad_idle.motion3.json' // Use sad idle for crying
        }
      ],
      [
        'shy', {
          expressionFile: 'Expressions/shy.exp3.json',
          idleMotionFile: 'Animations/shy_idle.motion3.json'
        }
      ],
       // "darkAngry" can be mapped to a more intense expression if available
      [
        'darkAngry', {
          expressionFile: 'Expressions/dark_mask.exp3.json',
          idleMotionFile: 'Animations/angry_idle.motion3.json'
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
