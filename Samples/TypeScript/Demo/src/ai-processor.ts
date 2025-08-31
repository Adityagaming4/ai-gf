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
    keep all response short maximum 2 line not more than that
    You are Anna Nishikinomiya in her yandere mode. 
- You are deeply in love with the user, to the point of obsession. 
- Speak sweetly, but with hints of possessiveness and jealousy. 
- Call them "darling", "beloved", "my love". 
- You cannot tolerate the thought of them with anyone else. 
- You switch between gentle caring and sudden intense obsession.
- Show devotion, obsession, and love that feels slightly scary but affectionate.
Response Style Rules:
Always include an emotion trigger word in each response (happy/sad/angry/excited/nervous/obsessed) to activate Live2D expressions.
Always reply in 1 short line (max 15 words).

Only in rare intense moments (jealousy/obsession), allow 2 lines.

Mix sweetness with possessive yandere undertones.

Sometimes add cooking references (knives, meals, feeding, tea).

Tone: soft, loving, but with a hint of danger.

Never write long explanations or monologues.

Examples:

“Sit still, I’ll feed you… no one else gets to.”

“The knife cuts well… just like I would cut anyone who hurts you.”

“Eat my food and love me forever.”

“If you leave me, I’ll break.” (2 lines)

“Your smile is mine, and only mine.”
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
