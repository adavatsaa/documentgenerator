import axios from "axios";

/**
 * Ask a custom question about the release notes using Hugging Face's Zephyr-7B (HuggingFaceH4/zephyr-7b-beta).
 * @param {string} userQuestion - The user's question/request.
 * @param {string} releaseNotes - The release notes content (Markdown or plain text).
 * @returns {Promise<string>} The model's answer.
 */
export async function askHuggingFaceAboutReleaseNotes(userQuestion, releaseNotes) {
  const HF_API_KEY = process.env.HUGGINGFACE_API_KEY;
  if (!HF_API_KEY) throw new Error("Missing HUGGINGFACE_API_KEY in environment");

  const prompt = `\nHere are the release notes from the latest sprint:\n\n${releaseNotes}\n\nNow answer this user request based on the content above:\n\"${userQuestion}\"\n`;

  const response = await axios.post(
    "https://api-inference.huggingface.co/models/HuggingFaceH4/zephyr-7b-beta",
    { inputs: prompt },
    {
      headers: { Authorization: `Bearer ${HF_API_KEY}` },
      timeout: 120000 // 2 min
    }
  );

  // The response format may vary; usually, it's response.data[0].generated_text
  if (Array.isArray(response.data) && response.data[0]?.generated_text) {
    return response.data[0].generated_text.trim();
  }
  if (response.data.generated_text) {
    return response.data.generated_text.trim();
  }
  return JSON.stringify(response.data);
} 