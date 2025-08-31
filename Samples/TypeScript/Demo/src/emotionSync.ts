import { EmotionResult } from './emotionAnalyzer';

export interface EmotionMapping {
  primary: { param: string; value: number };
  secondary?: { param: string; value: number };
  tertiary?: { param: string; value: number };
  duration: number;
  intensity: number;
  fadeSpeed?: number;
}

export interface EmotionBlend {
  param: string;
  value: number;
  blendMode: 'replace' | 'additive' | 'multiply';
}

export interface AnimationTrigger {
  param: string;
  value: number;
  duration: number;
  easeType: 'linear' | 'easeIn' | 'easeOut' | 'bounce';
}

export class EmotionSync {
  private animationQueue: AnimationTrigger[] = [];
  private currentEmotion: string = 'neutral';
  private emotionTimeout: ReturnType<typeof setTimeout> | null = null;
  private activeEmotions: Map<string, EmotionBlend> = new Map();
  private emotionHistory: Array<{ emotion: string; timestamp: number; intensity: number }> = [];
  private maxHistoryLength: number = 10;

  // Comprehensive emotion mappings utilizing ALL available Lisette parameters
  private readonly emotionMappings: Record<string, EmotionMapping> = {
    // Basic positive emotions
    happy: {
      primary: { param: 'ParamMouthForm', value: 1.0 }, // Smile
      secondary: { param: 'ParamEyeLSmile', value: 0.8 }, // Smiling left eye
      tertiary: { param: 'ParamEyeRSmile', value: 0.8 }, // Smiling right eye
      duration: 3000,
      intensity: 1.0,
      fadeSpeed: 0.03
    },
    
    joyful: {
      primary: { param: 'ParamCheek', value: 1.0 }, // Blush
      secondary: { param: 'ParamMouthForm', value: 0.9 }, // Big smile
      tertiary: { param: 'ParamEyeLSmile', value: 1.0 }, // Very happy eyes
      duration: 4000,
      intensity: 1.2,
      fadeSpeed: 0.02
    },

    excited: {
      primary: { param: 'ParamFrenzy', value: 0.8 }, // Energetic
      secondary: { param: 'ParamEyeLOpen', value: 1.3 }, // Wide eyes
      tertiary: { param: 'ParamEyeROpen', value: 1.3 }, // Wide eyes
      duration: 3500,
      intensity: 1.1,
      fadeSpeed: 0.04
    },

    cheerful: {
      primary: { param: 'ParamMouthForm', value: 0.7 },
      secondary: { param: 'ParamCheek', value: 0.6 },
      tertiary: { param: 'ParamBrowLY', value: 0.3 }, // Raised eyebrows
      duration: 3000,
      intensity: 0.9,
      fadeSpeed: 0.03
    },

    // Negative emotions
    sad: {
      primary: { param: 'ParamSad', value: 1.0 },
      secondary: { param: 'ParamBrowLY', value: -0.8 }, // Lowered eyebrows
      tertiary: { param: 'ParamBrowRY', value: -0.8 },
      duration: 5000,
      intensity: 1.0,
      fadeSpeed: 0.02
    },

    melancholy: {
      primary: { param: 'ParamSad', value: 0.7 },
      secondary: { param: 'ParamEyeLOpen', value: 0.7 }, // Half-closed eyes
      tertiary: { param: 'ParamEyeROpen', value: 0.7 },
      duration: 6000,
      intensity: 0.8,
      fadeSpeed: 0.015
    },

    crying: {
      primary: { param: 'ParamTear', value: 1.0 },
      secondary: { param: 'ParamSad', value: 0.8 },
      tertiary: { param: 'ParamTearRDrop', value: 1.0 }, // Tears falling
      duration: 8000,
      intensity: 1.2,
      fadeSpeed: 0.01
    },

    weeping: {
      primary: { param: 'ParamTearL3', value: 1.0 },
      secondary: { param: 'ParamTearR3', value: 1.0 },
      tertiary: { param: 'ParamDarkSad', value: 0.6 },
      duration: 10000,
      intensity: 1.5,
      fadeSpeed: 0.008
    },

    // Anger spectrum
    angry: {
      primary: { param: 'ParamAngry', value: 1.0 },
      secondary: { param: 'ParamBrowLForm', value: 1.0 }, // Angry eyebrows
      tertiary: { param: 'ParamBrowRForm', value: 1.0 },
      duration: 4000,
      intensity: 1.1,
      fadeSpeed: 0.04
    },

    furious: {
      primary: { param: 'ParamDarkAngry', value: 1.0 },
      secondary: { param: 'ParamRedGlow', value: 0.8 }, // Red aura
      tertiary: { param: 'ParamAngry', value: 0.7 },
      duration: 6000,
      intensity: 1.4,
      fadeSpeed: 0.025
    },

    irritated: {
      primary: { param: 'ParamAngry', value: 0.6 },
      secondary: { param: 'ParamBrowLForm', value: 0.5 },
      tertiary: { param: 'ParamMouthForm', value: -0.3 }, // Slight frown
      duration: 3000,
      intensity: 0.8,
      fadeSpeed: 0.05
    },

    rage: {
      primary: { param: 'ParamDarkAngry', value: 1.0 },
      secondary: { param: 'ParamRedGlow', value: 1.0 },
      tertiary: { param: 'ParamRedHighlight', value: 0.8 },
      duration: 8000,
      intensity: 1.6,
      fadeSpeed: 0.02
    },

    // Surprise spectrum
    surprised: {
      primary: { param: 'ParamEyeLOpen', value: 1.4 },
      secondary: { param: 'ParamEyeROpen', value: 1.4 },
      tertiary: { param: 'ParamMouthOpenY', value: 0.6 },
      duration: 2500,
      intensity: 1.0,
      fadeSpeed: 0.06
    },

    shocked: {
      primary: { param: 'ParamEyeLOpen', value: 1.6 },
      secondary: { param: 'ParamEyeROpen', value: 1.6 },
      tertiary: { param: 'ParamBrowLY', value: 0.8 },
      duration: 4000,
      intensity: 1.3,
      fadeSpeed: 0.04
    },

    amazed: {
      primary: { param: 'ParamEyeLOpen', value: 1.3 },
      secondary: { param: 'ParamEyeROpen', value: 1.3 },
      tertiary: { param: 'ParamMouthForm', value: 0.4 }, // Slight smile
      duration: 3500,
      intensity: 1.1,
      fadeSpeed: 0.035
    },

    // Fear spectrum
    scared: {
      primary: { param: 'ParamEyeLOpen', value: 1.2 },
      secondary: { param: 'ParamEyeROpen', value: 1.2 },
      tertiary: { param: 'ParamSad', value: 0.4 },
      duration: 5000,
      intensity: 1.0,
      fadeSpeed: 0.03
    },

    terrified: {
      primary: { param: 'ParamEyeLOpen', value: 1.5 },
      secondary: { param: 'ParamEyeROpen', value: 1.5 },
      tertiary: { param: 'ParamTear', value: 0.6 },
      duration: 7000,
      intensity: 1.4,
      fadeSpeed: 0.02
    },

    // Complex emotional states
    embarrassed: {
      primary: { param: 'ParamCheek', value: 0.9 },
      secondary: { param: 'ParamEyeLOpen', value: 0.8 }, // Shy eyes
      tertiary: { param: 'ParamEyeROpen', value: 0.8 },
      duration: 4000,
      intensity: 0.9,
      fadeSpeed: 0.025
    },

    shy: {
      primary: { param: 'ParamCheek', value: 0.6 },
      secondary: { param: 'ParamEyeLOpen', value: 0.7 },
      tertiary: { param: 'ParamEyeROpen', value: 0.7 },
      duration: 5000,
      intensity: 0.7,
      fadeSpeed: 0.02
    },

    confused: {
      primary: { param: 'ParamBrowLForm', value: 0.4 },
      secondary: { param: 'ParamBrowRForm', value: -0.4 }, // Asymmetric brows
      tertiary: { param: 'ParamMouthForm', value: -0.2 },
      duration: 3500,
      intensity: 0.8,
      fadeSpeed: 0.04
    },

    contemplative: {
      primary: { param: 'ParamEyeLOpen', value: 0.8 },
      secondary: { param: 'ParamEyeROpen', value: 0.8 },
      tertiary: { param: 'ParamBrowLY', value: -0.2 },
      duration: 6000,
      intensity: 0.6,
      fadeSpeed: 0.015
    },

    // Dark/Intense emotions
    despair: {
      primary: { param: 'ParamDarkSad', value: 1.0 },
      secondary: { param: 'ParamTearL4', value: 1.0 },
      tertiary: { param: 'ParamTearR4', value: 1.0 },
      duration: 12000,
      intensity: 1.8,
      fadeSpeed: 0.005
    },

    anguish: {
      primary: { param: 'ParamDarkSad', value: 0.9 },
      secondary: { param: 'ParamDarkAngry', value: 0.4 },
      tertiary: { param: 'ParamTear', value: 0.8 },
      duration: 10000,
      intensity: 1.6,
      fadeSpeed: 0.008
    },

    manic: {
      primary: { param: 'ParamDarkFrenzy', value: 1.0 },
      secondary: { param: 'ParamRedGlow', value: 0.9 },
      tertiary: { param: 'ParamEyeLOpen', value: 1.4 },
      duration: 7000,
      intensity: 1.7,
      fadeSpeed: 0.03
    },

    // Special states
    mysterious: {
      primary: { param: 'ParamDarkMask', value: 1.0 },
      secondary: { param: 'ParamEyeLOpen', value: 0.9 },
      tertiary: { param: 'ParamEyeROpen', value: 0.9 },
      duration: 8000,
      intensity: 1.2,
      fadeSpeed: 0.015
    },

    dramatic: {
      primary: { param: 'ParamRedGlow', value: 1.0 },
      secondary: { param: 'ParamRedHighlight', value: 0.7 },
      tertiary: { param: 'ParamAngry', value: 0.3 },
      duration: 5000,
      intensity: 1.3,
      fadeSpeed: 0.025
    },

    intense: {
      primary: { param: 'ParamRedHighlight', value: 1.0 },
      secondary: { param: 'ParamEyeLOpen', value: 1.2 },
      tertiary: { param: 'ParamEyeROpen', value: 1.2 },
      duration: 4000,
      intensity: 1.4,
      fadeSpeed: 0.035
    },

    // Playful emotions
    mischievous: {
      primary: { param: 'ParamEyeLSmile', value: 0.8 },
      secondary: { param: 'ParamMouthForm', value: 0.6 },
      tertiary: { param: 'ParamBrowLForm', value: 0.3 },
      duration: 3000,
      intensity: 0.9,
      fadeSpeed: 0.04
    },

    playful: {
      primary: { param: 'ParamMouthForm', value: 0.8 },
      secondary: { param: 'ParamEyeLSmile', value: 0.7 },
      tertiary: { param: 'ParamEyeRSmile', value: 0.7 },
      duration: 3500,
      intensity: 1.0,
      fadeSpeed: 0.035
    },

    // Neutral and calm states
    neutral: {
      primary: { param: 'ParamMouthForm', value: 0.0 },
      secondary: { param: 'ParamEyeLOpen', value: 1.0 },
      tertiary: { param: 'ParamEyeROpen', value: 1.0 },
      duration: 1000,
      intensity: 0.0,
      fadeSpeed: 0.05
    },

    calm: {
      primary: { param: 'ParamEyeLOpen', value: 0.9 },
      secondary: { param: 'ParamEyeROpen', value: 0.9 },
      tertiary: { param: 'ParamMouthForm', value: 0.1 },
      duration: 8000,
      intensity: 0.5,
      fadeSpeed: 0.01
    },

    serene: {
      primary: { param: 'ParamEyeLOpen', value: 0.8 },
      secondary: { param: 'ParamEyeROpen', value: 0.8 },
      tertiary: { param: 'ParamMouthForm', value: 0.2 },
      duration: 10000,
      intensity: 0.6,
      fadeSpeed: 0.008
    }
  };

  // Emotion combination rules
  private readonly emotionCombinations: Record<string, string[]> = {
    bittersweet: ['sad', 'happy'],
    conflicted: ['angry', 'sad'],
    overwhelmed: ['surprised', 'scared'],
    euphoric: ['joyful', 'excited'],
    heartbroken: ['despair', 'crying'],
    livid: ['furious', 'intense'],
    elated: ['joyful', 'amazed']
  };

  public getEmotionForModel(emotionResult: EmotionResult): EmotionBlend[] | null {
    if (emotionResult.confidence < 0.3) {
      return null;
    }

    const mapping = this.emotionMappings[emotionResult.emotion];
    if (!mapping) {
      // Try to find combination
      const combination = this.emotionCombinations[emotionResult.emotion];
      if (combination) {
        return this.blendEmotions(combination, emotionResult.intensity);
      }
      return null;
    }

    const intensityMultiplier = emotionResult.intensity * mapping.intensity;
    const blends: EmotionBlend[] = [];

    // Primary emotion
    blends.push({
      param: mapping.primary.param,
      value: mapping.primary.value * intensityMultiplier,
      blendMode: 'replace'
    });

    // Secondary emotion
    if (mapping.secondary) {
      blends.push({
        param: mapping.secondary.param,
        value: mapping.secondary.value * intensityMultiplier * 0.8,
        blendMode: 'additive'
      });
    }

    // Tertiary emotion
    if (mapping.tertiary) {
      blends.push({
        param: mapping.tertiary.param,
        value: mapping.tertiary.value * intensityMultiplier * 0.6,
        blendMode: 'additive'
      });
    }

    return blends;
  }

  private blendEmotions(emotionNames: string[], intensity: number): EmotionBlend[] {
    const blends: EmotionBlend[] = [];
    const weight = 1.0 / emotionNames.length;

    for (const emotionName of emotionNames) {
      const mapping = this.emotionMappings[emotionName];
      if (mapping) {
        const adjustedIntensity = intensity * weight * mapping.intensity;
        
        blends.push({
          param: mapping.primary.param,
          value: mapping.primary.value * adjustedIntensity,
          blendMode: 'additive'
        });

        if (mapping.secondary) {
          blends.push({
            param: mapping.secondary.param,
            value: mapping.secondary.value * adjustedIntensity * 0.7,
            blendMode: 'additive'
          });
        }
      }
    }

    return blends;
  }

  public setEmotion(emotionResult: EmotionResult): EmotionBlend[] | null {
    const emotions = this.getEmotionForModel(emotionResult);
    
    if (emotions) {
      this.currentEmotion = emotionResult.emotion;
      
      // Add to emotion history
      this.emotionHistory.push({
        emotion: emotionResult.emotion,
        timestamp: Date.now(),
        intensity: emotionResult.intensity
      });

      // Limit history length
      if (this.emotionHistory.length > this.maxHistoryLength) {
        this.emotionHistory.shift();
      }
      
      // Store active emotions with blend modes
      emotions.forEach(emotion => {
        this.activeEmotions.set(emotion.param, emotion);
      });
      
      // Clear existing emotion timeout
      if (this.emotionTimeout) {
        clearTimeout(this.emotionTimeout);
      }
      
      // Set timeout to reset emotion
      const mapping = this.emotionMappings[emotionResult.emotion];
      if (mapping) {
        this.emotionTimeout = setTimeout(() => {
          this.resetToNeutral();
        }, mapping.duration);
      }
    }
    
    return emotions;
  }

  public getCurrentEmotion(): string {
    return this.currentEmotion;
  }

  public getActiveEmotions(): Map<string, EmotionBlend> {
    return this.activeEmotions;
  }

  public getEmotionHistory(): Array<{ emotion: string; timestamp: number; intensity: number }> {
    return [...this.emotionHistory];
  }

  // Enhanced emotion fading with different strategies
  public fadeEmotions(deltaTime: number = 16.67): Map<string, EmotionBlend> {
    const fadedEmotions = new Map<string, EmotionBlend>();
    
    for (const [param, emotion] of this.activeEmotions) {
      const mapping = this.emotionMappings[this.currentEmotion];
      const fadeSpeed = mapping?.fadeSpeed || 0.03;
      const fadeAmount = fadeSpeed * (deltaTime / 16.67); // Normalize to 60 FPS
      
      const newValue = Math.max(0, emotion.value - fadeAmount);
      
      if (newValue > 0.01) {
        fadedEmotions.set(param, {
          ...emotion,
          value: newValue
        });
      }
    }
    
    this.activeEmotions = fadedEmotions;
    
    // Auto-reset to neutral if no emotions remain
    if (fadedEmotions.size === 0 && this.currentEmotion !== 'neutral') {
      this.resetToNeutral();
    }
    
    return fadedEmotions;
  }

  // Smooth transition between emotions
  public transitionToEmotion(emotionResult: EmotionResult, transitionSpeed: number = 0.05): void {
    const targetEmotions = this.getEmotionForModel(emotionResult);
    if (!targetEmotions) return;

    // Gradually fade current emotions while introducing new ones
    const transitionInterval = setInterval(() => {
      let transitionComplete = true;

      // Fade out old emotions
      for (const [param, emotion] of this.activeEmotions) {
        const isTargetParam = targetEmotions.some(target => target.param === param);
        if (!isTargetParam) {
          const newValue = Math.max(0, emotion.value - transitionSpeed);
          if (newValue > 0.01) {
            this.activeEmotions.set(param, { ...emotion, value: newValue });
            transitionComplete = false;
          } else {
            this.activeEmotions.delete(param);
          }
        }
      }

      // Fade in new emotions
      for (const targetEmotion of targetEmotions) {
        const currentEmotion = this.activeEmotions.get(targetEmotion.param);
        const targetValue = targetEmotion.value;
        
        if (!currentEmotion) {
          this.activeEmotions.set(targetEmotion.param, {
            ...targetEmotion,
            value: transitionSpeed
          });
          transitionComplete = false;
        } else if (Math.abs(currentEmotion.value - targetValue) > 0.01) {
          const direction = targetValue > currentEmotion.value ? 1 : -1;
          const newValue = currentEmotion.value + (direction * transitionSpeed);
          const clampedValue = direction > 0 ? 
            Math.min(targetValue, newValue) : 
            Math.max(targetValue, newValue);
          
          this.activeEmotions.set(targetEmotion.param, {
            ...currentEmotion,
            value: clampedValue
          });
          
          if (Math.abs(clampedValue - targetValue) > 0.01) {
            transitionComplete = false;
          }
        }
      }

      if (transitionComplete) {
        clearInterval(transitionInterval);
        this.setEmotion(emotionResult); // Finalize the emotion state
      }
    }, 16); // ~60 FPS updates
  }

  private resetToNeutral(): void {
    this.currentEmotion = 'neutral';
    this.activeEmotions.clear();
    
    // Set neutral expression
    const neutralMapping = this.emotionMappings.neutral;
    this.activeEmotions.set(neutralMapping.primary.param, {
      param: neutralMapping.primary.param,
      value: neutralMapping.primary.value,
      blendMode: 'replace'
    });
  }

  // Utility method to check emotion compatibility
  public areEmotionsCompatible(emotion1: string, emotion2: string): boolean {
    const incompatiblePairs = [
      ['happy', 'sad'],
      ['angry', 'calm'],
      ['excited', 'serene'],
      ['joyful', 'despair']
    ];

    return !incompatiblePairs.some(pair => 
      (pair.includes(emotion1) && pair.includes(emotion2))
    );
  }

  // Get dominant emotion from history
  public getDominantEmotion(timeWindow: number = 5000): string {
    const now = Date.now();
    const recentEmotions = this.emotionHistory.filter(
      entry => now - entry.timestamp <= timeWindow
    );

    const emotionCounts = new Map<string, number>();
    recentEmotions.forEach(entry => {
      const count = emotionCounts.get(entry.emotion) || 0;
      emotionCounts.set(entry.emotion, count + entry.intensity);
    });

    let dominantEmotion = 'neutral';
    let maxCount = 0;
    
    for (const [emotion, count] of emotionCounts) {
      if (count > maxCount) {
        maxCount = count;
        dominantEmotion = emotion;
      }
    }

    return dominantEmotion;
  }

  // Clear all emotions and reset
  public clearAllEmotions(): void {
    if (this.emotionTimeout) {
      clearTimeout(this.emotionTimeout);
      this.emotionTimeout = null;
    }
    
    this.activeEmotions.clear();
    this.emotionHistory.length = 0;
    this.resetToNeutral();
  }

  public dequeueAnimation(): AnimationTrigger | undefined {
    return this.animationQueue.shift();
  }
  
  public queueAnimation(animations: AnimationTrigger[]): void {
    this.animationQueue.push(...animations);
  }
  
  public getAnimationQueue(): AnimationTrigger[] {
    return [...this.animationQueue];
  }
}
