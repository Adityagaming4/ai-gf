import { EmotionResult } from './emotionAnalyzer';

export interface EmotionParameter {
  param: string;
  value: number;
  blendMode: 'replace' | 'additive' | 'multiply';
}

export interface EmotionMapping {
  parameters: EmotionParameter[];
  intensity: number;
  duration: number;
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

  // Updated with confirmed working parameters from debug log
  private EMOTION_MAPPINGS: Record<string, EmotionMapping> = {
    happy: {
      parameters: [
        { param: 'ParamMouthForm', value: 1.0, blendMode: 'replace' },        // Confirmed working (index 26)
        { param: 'ParamCheek', value: 0.5, blendMode: 'replace' },           // Confirmed working (index 78)
        { param: 'ParamEyeLSmile', value: 0.8, blendMode: 'replace' },       // Confirmed working (index 34)
        { param: 'ParamEyeRSmile', value: 0.8, blendMode: 'replace' }        // Mirror left eye (index 54)
      ],
      intensity: 0.8,
      duration: 2000,
      fadeSpeed: 1.0
    },

    sad: {
      parameters: [
        { param: 'ParamSad', value: 1.0, blendMode: 'replace' },             // Parameter index 77
        { param: 'ParamTear', value: 0.8, blendMode: 'replace' },            // Parameter index 83
        { param: 'ParamTearRDrop', value: 0.6, blendMode: 'replace' },       // Parameter index 90
        { param: 'ParamTearLDrop', value: 0.6, blendMode: 'replace' },       // Parameter index 91
        { param: 'ParamMouthForm', value: -0.5, blendMode: 'replace' }       // Sad mouth shape
      ],
      intensity: 0.9,
      duration: 3000,
      fadeSpeed: 0.8
    },

    angry: {
      parameters: [
        { param: 'ParamAngry', value: 1.0, blendMode: 'replace' },           // Parameter index 75
        { param: 'ParamBrowLForm', value: -1.0, blendMode: 'replace' },      // Parameter index 36 (angry brows)
        { param: 'ParamBrowRForm', value: -1.0, blendMode: 'replace' },      // Parameter index 56
        { param: 'ParamMouthForm', value: -0.8, blendMode: 'replace' }       // Angry mouth shape
      ],
      intensity: 0.8,
      duration: 2500,
      fadeSpeed: 1.2
    },

    surprised: {
      parameters: [
        { param: 'ParamEyeLOpen', value: 1.2, blendMode: 'replace' },        // Parameter index 33 (wide eyes)
        { param: 'ParamEyeROpen', value: 1.2, blendMode: 'replace' },        // Parameter index 53
        { param: 'ParamMouthOpenY', value: 0.6, blendMode: 'replace' }       // Parameter index 27 (open mouth)
      ],
      intensity: 0.6,
      duration: 1500,
      fadeSpeed: 1.5
    },

    frenzy: {
      parameters: [
        { param: 'ParamFrenzy', value: 1.0, blendMode: 'replace' },          // Parameter index 76
        { param: 'ParamEyeLOpen', value: 1.2, blendMode: 'replace' },        // Wide eyes
        { param: 'ParamEyeROpen', value: 1.2, blendMode: 'replace' }
      ],
      intensity: 0.9,
      duration: 2000,
      fadeSpeed: 1.3
    },

    darkAngry: {
      parameters: [
        { param: 'ParamDarkAngry', value: 1.0, blendMode: 'replace' },       // Parameter index 79
        { param: 'ParamAngry', value: 0.6, blendMode: 'replace' },
        { param: 'ParamRedGlow', value: 0.4, blendMode: 'replace' },         // Parameter index 104
        { param: 'ParamDarkMask', value: 0.3, blendMode: 'replace' }         // Parameter index 82
      ],
      intensity: 1.0,
      duration: 3000,
      fadeSpeed: 0.8
    },

    crying: {
      parameters: [
        { param: 'ParamSad', value: 1.0, blendMode: 'replace' },
        { param: 'ParamDarkSad', value: 0.8, blendMode: 'replace' },         // Parameter index 81
        { param: 'ParamTear', value: 1.0, blendMode: 'replace' },
        { param: 'ParamTearR3', value: 0.8, blendMode: 'replace' },          // Parameter index 84
        { param: 'ParamTearL3', value: 0.8, blendMode: 'replace' },          // Parameter index 85
        { param: 'ParamTearRDrop', value: 1.0, blendMode: 'replace' },
        { param: 'ParamTearLDrop', value: 1.0, blendMode: 'replace' },
        { param: 'ParamTearRMove', value: 0.5, blendMode: 'replace' },       // Parameter index 98
        { param: 'ParamTearLMove', value: 0.5, blendMode: 'replace' }        // Parameter index 99
      ],
      intensity: 1.0,
      duration: 4000,
      fadeSpeed: 0.6
    },

    dramatic: {
      parameters: [
        { param: 'ParamDarkMask', value: 0.8, blendMode: 'replace' },
        { param: 'ParamRedGlow', value: 0.6, blendMode: 'replace' },
        { param: 'ParamRedGlowSway', value: 0.4, blendMode: 'replace' },     // Parameter index 106
        { param: 'ParamRedGlowMove', value: 5.0, blendMode: 'replace' }      // Parameter index 105
      ],
      intensity: 0.9,
      duration: 3500,
      fadeSpeed: 0.7
    },

    shy: {
      parameters: [
        { param: 'ParamCheek', value: 0.9, blendMode: 'replace' },           // Blushing
        { param: 'ParamEyeLOpen', value: 0.6, blendMode: 'replace' },        // Slightly closed eyes
        { param: 'ParamEyeROpen', value: 0.6, blendMode: 'replace' },
        { param: 'ParamMouthForm', value: 0.3, blendMode: 'replace' }        // Slight smile
      ],
      intensity: 0.7,
      duration: 2000,
      fadeSpeed: 0.9
    },

    neutral: {
      parameters: [],
      intensity: 0.0,
      duration: 1000,
      fadeSpeed: 1.0
    }
  };

  // Emotion combination rules
  private readonly emotionCombinations: Record<string, string[]> = {
    bittersweet: ['sad', 'happy'],
    conflicted: ['angry', 'sad'],
    overwhelmed: ['surprised', 'frenzy'],
    euphoric: ['happy', 'frenzy'],
    heartbroken: ['sad', 'crying'],
    livid: ['angry', 'darkAngry'],
    elated: ['happy', 'surprised']
  };

  public getEmotionForModel(emotionResult: EmotionResult): EmotionBlend[] | null {
    if (emotionResult.confidence < 0.3) {
      return null;
    }

    const mapping = this.EMOTION_MAPPINGS[emotionResult.emotion];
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

    mapping.parameters.forEach((param, index) => {
      const intensityScale = index === 0 ? 1.0 : (index === 1 ? 0.8 : 0.6);
      blends.push({
        param: param.param,
        value: param.value * intensityMultiplier * intensityScale,
        blendMode: param.blendMode
      });
    });

    return blends;
  }

  private blendEmotions(emotionNames: string[], intensity: number): EmotionBlend[] {
    const blends: EmotionBlend[] = [];
    const weight = 1.0 / emotionNames.length;

    for (const emotionName of emotionNames) {
      const mapping = this.EMOTION_MAPPINGS[emotionName];
      if (mapping) {
        const adjustedIntensity = intensity * weight * mapping.intensity;
        
        mapping.parameters.forEach((param, index) => {
          const intensityScale = index === 0 ? 1.0 : 0.7;
          blends.push({
            param: param.param,
            value: param.value * adjustedIntensity * intensityScale,
            blendMode: 'additive'
          });
        });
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
      const mapping = this.EMOTION_MAPPINGS[emotionResult.emotion];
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
      const mapping = this.EMOTION_MAPPINGS[this.currentEmotion];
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
    
    const neutralMapping = this.EMOTION_MAPPINGS.neutral;
    if (neutralMapping.parameters.length > 0) {
      this.activeEmotions.set(neutralMapping.parameters[0].param, {
        param: neutralMapping.parameters[0].param,
        value: neutralMapping.parameters[0].value,
        blendMode: neutralMapping.parameters[0].blendMode
      });
    }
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
