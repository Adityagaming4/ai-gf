// emotionAnalyzer.ts
export interface EmotionResult {
  emotion: string;
  confidence: number;
  intensity: number;
}

export class EmotionAnalyzer {
  private readonly emotionKeywords = {
    // Match exactly with EmotionSync mappings
    happy: ['happy', 'joy', 'joyful', 'glad', 'cheerful', 'smile', 'laugh', 'wonderful', 'amazing', 'great', 'awesome', 'fantastic', 'excited', 'thrilled', 'overjoyed', 'ecstatic', '😊', '😄', '😁'],
    
    sad: ['sad', 'unhappy', 'down', 'blue', 'melancholy', 'disappointed', 'upset', 'devastated', 'heartbroken', 'crushed', 'destroyed', 'shattered', 'broken', '😢', '😞'],
    
    angry: ['angry', 'mad', 'annoyed', 'irritated', 'frustrated', 'pissed', '😠', '😡'],
    
    surprised: ['surprised', 'shocked', 'amazed', 'stunned', 'astonished', 'wow', 'omg', '😱', '😲', '😯'],
    
    frenzy: ['excited', 'energetic', 'pumped', 'hyped', 'enthusiastic', 'eager', 'manic', 'chaotic', 'wild', 'frenzied', 'unhinged', 'crazy', 'obsessed', 'possessive', 'yandere', 'mine', 'only', 'always', 'belong', 'darling', 'beloved', 'my love'],
    
    darkAngry: ['furious', 'rage', 'livid', 'enraged', 'seething', 'incensed', 'absolutely furious', 'beyond angry', 'seeing red', 'boiling with rage', '🤬'],
    
    crying: ['cry', 'crying', 'tears', 'weep', 'sob', 'weeping', 'bawling', 'wailing', 'tearful', 'sobbing', 'blubbering', 'howling', '😭'],
    
    dramatic: ['dramatic', 'theatrical', 'intense', 'passionate', 'powerful', 'mysterious', 'secretive', 'enigmatic', 'hidden', 'shadowy'],
    
    shy: ['embarrassed', 'shy', 'blush', 'awkward', 'nervous', 'uncomfortable', 'bashful', '😳', '😅', '🤭'],
    
    neutral: ['okay', 'fine', 'normal', 'regular', 'standard', 'alright', 'whatever', 'confused', 'puzzled', 'uncertain', 'unclear', 'lost', 'bewildered', '🤔', '😕']
  };

  private analyzeKeywords(text: string): EmotionResult {
    const lowerText = text.toLowerCase();
    let maxScore = 0;
    let detectedEmotion = 'neutral';
    
    // Check for emotion keywords with weighted scoring
    for (const [emotion, keywords] of Object.entries(this.emotionKeywords)) {
      let score = 0;
      keywords.forEach(keyword => {
        if (lowerText.includes(keyword)) {
          // Weight longer, more specific phrases higher
          score += keyword.length > 8 ? 2 : 1;
        }
      });
      
      if (score > maxScore) {
        maxScore = score;
        detectedEmotion = emotion;
      }
    }

    // Calculate intensity based on various factors
    let intensity = 0.5;
    
    // Punctuation intensity
    if (text.includes('!')) intensity += 0.2;
    if (text.includes('!!')) intensity += 0.3;
    if (text.includes('!!!')) intensity += 0.4;
    if (text.includes('?!') || text.includes('!?')) intensity += 0.4;
    
    // Capitalization intensity
    const upperCaseWords = text.split(' ').filter(word => word === word.toUpperCase() && word.length > 2);
    intensity += upperCaseWords.length * 0.1;
    
    // Repetition intensity (like "sooo sad" or "very very angry")
    const repetitionPattern = /(\w+)\s+\1/gi;
    if (repetitionPattern.test(text)) intensity += 0.2;
    
    // Intensifier words
    const intensifiers = ['very', 'extremely', 'super', 'really', 'absolutely', 'completely', 'totally', 'utterly'];
    intensifiers.forEach(intensifier => {
      if (lowerText.includes(intensifier)) intensity += 0.15;
    });
    
    // Cap intensity
    intensity = Math.min(intensity, 1.0);

    return {
      emotion: detectedEmotion,
      confidence: maxScore > 0 ? Math.min(0.9, 0.5 + (maxScore * 0.1)) : 0.3,
      intensity: intensity
    };
  }

  public analyzeAIResponse(response: string): EmotionResult {
    return this.analyzeKeywords(response);
  }

  private analyzeSentiment(text: string): EmotionResult {
      // Placeholder for actual sentiment analysis integration (e.g., external API call)
      // For now, return a neutral result or a very weak emotion based on simple heuristics.
      const lowerText = text.toLowerCase();
      if (lowerText.includes('love') || lowerText.includes('happy')) {
          return { emotion: 'happy', confidence: 0.4, intensity: 0.6 };
      }
      if (lowerText.includes('hate') || lowerText.includes('angry')) {
          return { emotion: 'angry', confidence: 0.4, intensity: 0.6 };
      }
      return { emotion: 'neutral', confidence: 0.1, intensity: 0.1 };
  }

  private analyzeContext(text: string): EmotionResult {
      // Placeholder for more advanced context analysis (e.g., dialogue history, user profile)
      // For now, return a neutral result.
      return { emotion: 'neutral', confidence: 0.1, intensity: 0.1 };
  }

  private combineResults(...results: EmotionResult[]): EmotionResult {
      let finalEmotion: string = 'neutral';
      let maxConfidence: number = 0;
      let totalIntensity: number = 0;
      let activeResultsCount: number = 0;

      for (const result of results) {
          if (result.confidence > maxConfidence) {
              maxConfidence = result.confidence;
              finalEmotion = result.emotion;
          }
          totalIntensity += result.intensity;
          activeResultsCount++;
      }

      // Average intensity, or use max confidence intensity if more appropriate
      const combinedIntensity = activeResultsCount > 0 ? totalIntensity / activeResultsCount : 0;

      return {
          emotion: finalEmotion,
          confidence: maxConfidence,
          intensity: combinedIntensity
      };
  }

  public analyzeEmotion(text: string): EmotionResult {
      const keywordResult = this.analyzeKeywords(text);
      const sentimentResult = this.analyzeSentiment(text);
      const contextResult = this.analyzeContext(text);
      
      const finalResult = this.combineResults(keywordResult, sentimentResult, contextResult);
      console.log(`[EmotionAnalyzer] AI Response: "${text}"`);
      console.log(`[EmotionAnalyzer] Detected Emotion: ${finalResult.emotion}, Confidence: ${finalResult.confidence.toFixed(2)}, Intensity: ${finalResult.intensity.toFixed(2)}`);
      return finalResult;
  }
}
