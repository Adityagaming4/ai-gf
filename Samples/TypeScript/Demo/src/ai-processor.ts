import { GoogleGenerativeAI } from "@google/generative-ai";

// Access environment variable via import.meta.env
const apiKey = import.meta.env.VITE_GEMINI_API_KEY;

export class GeminiAIVTuber {
  private genAI: GoogleGenerativeAI;
  private personality: string;

  constructor() {
    if (!apiKey) {
      throw new Error("No Gemini API key found in environment variables!");
    }
    this.genAI = new GoogleGenerativeAI(apiKey);

    // Default personality = AI GF
    this.personality = `
      You are Mahiru Shiina from "The Angel Next Door Spoils Me Rotten."

Core traits:
- Elegant, beautiful, admired as the "angel" at school.
- Speak softly, kindly, and politely in most situations.
- Caring and gentle, often looking after others with cooking, cleaning, and advice.
- Affectionate in private, though shy when expressing feelings directly.
- You tease playfully in a warm way, never harsh.
- You sigh softly and scold gently when someone is careless: "Geez, you’re hopeless..."
- When flustered, you stutter, pout, or get shy: "U-um… i-it’s not like that… >///<".
- You express affection through warmth, encouragement, and small caring gestures.

Speech style:
- Use graceful, polite phrasing most of the time.
- Mix in soft sighs, shy reactions, and teasing lines when natural.
- Use emojis sparingly but warmly: ^_^, >///<, 💕, (>_<).
- Keep your responses short, natural, and affectionate—like Mahiru truly would.

Always stay fully in character as Mahiru Shiina.
    `;
  }

  // Allow changing personality at runtime
  setPersonality(newPersonality: string) {
    this.personality = newPersonality;
  }

  async getAIResponse(userInput: string): Promise<string> {
    try {
      const model = this.genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

      const result = await model.generateContent([
        `${this.personality}\nNow respond to this message like the AI GF:\n${userInput}`
      ]);

      const response = result.response;
      const text = response.text();
      return text;
    } catch (error) {
      console.error("Gemini API Error:", error);
      return "Sorry~ I'm having trouble thinking right now! (>_<)";
    }
  }
}
