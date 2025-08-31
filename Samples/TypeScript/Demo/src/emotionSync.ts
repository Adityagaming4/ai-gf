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
  private emotionMappings: Record<string, EmotionMapping> = {};
  private emotionCombinations: Record<string, string[]> = {};

  constructor() {
    this.loadEmotionConfig();
  }

  private async loadEmotionConfig(): Promise<void> {
    try {
      const config = await fetch('./emotion-config.json').then(r => r.json());
      this.emotionMappings = config.emotionMappings;
      this.emotionCombinations = config.emotionCombinations;
      console.log('[EmotionSync] Successfully loaded emotion-config.json.');
      console.log(`[EmotionSync] Mappings loaded: ${Object.keys(this.emotionMappings).length} emotion mappings.`);
    } catch (error) {
      console.error('❌ [EmotionSync] Failed to load emotion config:', error);
      // Ensure mappings are empty if loading fails
      this.emotionMappings = {};
      this.emotionCombinations = {};
    }
  }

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
      const mapping = this.emotionMappings[emotionName];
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
      
      // Log the initial emotion blends being set
      console.group(`🎭 [EmotionSync] Setting emotion '${emotionResult.emotion}'`);
      console.log(`Input - Confidence: ${emotionResult.confidence.toFixed(3)}, Intensity: ${emotionResult.intensity.toFixed(3)}`);
      console.log(`📋 Generated ${emotions.length} blends:`, emotions.map(b => `${b.param}: ${b.value.toFixed(3)}`));
      console.groupEnd();
      
      // Clear existing emotion timeout
      if (this.emotionTimeout) {
        clearTimeout(this.emotionTimeout);
      }
      
      // Set timeout to reset emotion
      const mapping = this.emotionMappings[emotionResult.emotion];
      if (mapping) {
        this.emotionTimeout = setTimeout(() => {
          this.resetToNeutral();
          console.log(`[EmotionSync] Emotion '${emotionResult.emotion}' duration ended. Resetting to neutral.`);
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
    
    // Added logging at the beginning of fadeEmotions
    if (this.activeEmotions.size > 0) {
        console.log(`🌊 [EmotionSync] Fading ${this.activeEmotions.size} active emotions (dt: ${deltaTime.toFixed(2)}ms)`);
    }

    for (const [param, emotion] of this.activeEmotions) {
      const mapping = this.emotionMappings[this.currentEmotion];
      const fadeSpeed = mapping?.fadeSpeed || 0.03;
      const fadeAmount = fadeSpeed * (deltaTime / 16.67); // Normalize to 60 FPS
      
      const beforeFade = emotion.value; // Capture value before calculation
      const newValue = Math.max(0, emotion.value - fadeAmount);
      
      if (newValue > 0.01) {
        fadedEmotions.set(param, {
          ...emotion,
          value: newValue
        });
      }

      // Added logging inside the loop for individual parameter changes
      if (beforeFade !== newValue) {
          console.log(`   🔄 ${param}: ${beforeFade.toFixed(3)} → ${newValue.toFixed(3)}`);
      }
    }
    
    this.activeEmotions = fadedEmotions;
    
    // Log faded emotions if there are any active
    if (fadedEmotions.size > 0) {
      console.log(`[EmotionSync] Fading emotions. Active:`, Array.from(fadedEmotions.entries()).map(([param, blend]) => `${param}: ${blend.value.toFixed(2)}`));
    }
    
    // Auto-reset to neutral if no emotions remain
    if (fadedEmotions.size === 0 && this.currentEmotion !== 'neutral') {
      this.resetToNeutral();
      console.log(`[EmotionSync] All emotions faded. Resetting to neutral.`);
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
    
    const neutralMapping = this.emotionMappings.neutral;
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