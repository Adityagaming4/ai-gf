// emotionAnalyzer.ts
export interface EmotionResult {
  emotion: string;
  confidence: number;
  intensity: number;
}

export class EmotionAnalyzer {
  private readonly emotionKeywords = {
    // Basic positive emotions
    happy: ['happy', 'joy', 'joyful', 'glad', 'cheerful', 'smile', 'laugh', 'wonderful', 'amazing', 'great', 'awesome', 'fantastic', '😊', '😄', '😁'],
    excited: ['excited', 'thrilled', 'energetic', 'pumped', 'hyped', 'enthusiastic', 'eager'],
    overjoyed: ['overjoyed', 'ecstatic', 'elated', 'euphoric', 'blissful', 'delighted'],
    
    // Basic negative emotions
    sad: ['sad', 'unhappy', 'down', 'blue', 'melancholy', 'disappointed', 'upset', '😢', '😞'],
    angry: ['angry', 'mad', 'annoyed', 'irritated', 'frustrated', 'pissed', '😠', '😡'],
    confused: ['confused', 'puzzled', 'uncertain', 'unclear', 'lost', 'bewildered', '🤔', '😕'],
    
    // Intense emotions
    darkAngry: ['furious', 'rage', 'livid', 'enraged', 'seething', 'incensed', '🤬'],
    darkSad: ['devastated', 'heartbroken', 'crushed', 'destroyed', 'shattered', 'broken'],
    darkFrenzy: ['manic', 'chaotic', 'wild', 'frenzied', 'unhinged', 'crazy'],
    
    // Crying variations
    crying: ['cry', 'crying', 'tears', 'weep', 'sob', '😭'],
    weeping: ['weeping', 'bawling', 'wailing', 'tearful'],
    sobbing: ['sobbing', 'blubbering', 'howling'],
    
    // Special emotional states
    surprised: ['surprised', 'shocked', 'amazed', 'stunned', 'astonished', 'wow', 'omg', '😱', '😲', '😯'],
    embarrassed: ['embarrassed', 'shy', 'blush', 'awkward', 'nervous', 'uncomfortable', 'bashful', '😳', '😅', '🤭'],
    dramatic: ['dramatic', 'theatrical', 'intense', 'passionate', 'powerful'],
    mysterious: ['mysterious', 'secretive', 'enigmatic', 'hidden', 'shadowy'],
    
    // Physical/mental states
    sleepy: ['tired', 'sleepy', 'drowsy', 'exhausted', 'weary', 'fatigue'],
    winking: ['wink', 'winking', 'flirty', 'playful', 'teasing'],
    
    // Extreme combinations
    heartbroken: ['heartbroken', 'devastated by love', 'love lost', 'romantic pain'],
    furious: ['absolutely furious', 'beyond angry', 'seeing red', 'boiling with rage'],
    
    // Neutral
    neutral: ['okay', 'fine', 'normal', 'regular', 'standard', 'alright', 'whatever']
  };

  public analyzeText(text: string): EmotionResult {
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
    return this.analyzeText(response);
  }
}
