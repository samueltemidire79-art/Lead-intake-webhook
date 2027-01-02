import 'dotenv/config';
import express from 'express';
import { GoogleGenAI } from '@google/genai';

const app = express();
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ limit: '15mb', extended: true }));

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

const PORT = process.env.PORT || 3000;

async function generateContentStreamWithRetry(ai, requestOptions) {
  const primaryModel = process.env.GEMINI_MODEL || 'gemini-3.5-flash';
  const fallbackModel = 'gemini-3.5-flash-lite';

  const is503Unavailable = (err) => {
    if (!err) return false;
    const msg = String(err.message || err);
    return (
      err.status === 503 ||
      err.code === 503 ||
      err.status === 'UNAVAILABLE' ||
      err.code === 'UNAVAILABLE' ||
      msg.includes('503') ||
      msg.includes('UNAVAILABLE')
    );
  };

  const attemptCall = async (modelName) => {
    return await ai.models.generateContentStream({
      ...requestOptions,
      model: modelName,
    });
  };

  let lastError;
  // Try primary model: initial attempt + up to 2 retries (total 3 tries) with 1.5s delay
  for (let attempt = 0; attempt <= 2; attempt++) {
    try {
      return await attemptCall(primaryModel);
    } catch (err) {
      lastError = err;
      if (is503Unavailable(err) && attempt < 2) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        continue;
      }
      throw err;
    }
  }

  // Fall back to 'gemini-3.5-flash-lite' once if primary failed with 503/UNAVAILABLE
  if (is503Unavailable(lastError)) {
    try {
      return await attemptCall(fallbackModel);
    } catch (err) {
      throw err;
    }
  }

  throw lastError;
}

app.post('/webhook', async (req, res) => {
  const { name = 'Guest', message = '', image } = req.body || {};

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  const parts = [{ text: `Lead (${name}): ${message}` }];

  if (image && image.startsWith('data:')) {
    const [meta, base64] = image.split(',');
    const mimeType = meta.match(/data:(.*);base64/)?.[1] || 'image/jpeg';
    parts.push({ inlineData: { mimeType, data: base64 } });
  }

  try {
    res.write(`data: ${JSON.stringify({ category: 'Lead' })}\n\n`);

    const stream = await generateContentStreamWithRetry(ai, {
      contents: [{ role: 'user', parts }],
      config: {
        systemInstruction: 'Classify the incoming message as Lead, Support, or Spam. Then give accurate, factual, helpful answers without padding or making things up. Only state what you know; if something is uncertain or missing, say so clearly.',
        maxOutputTokens: 500
      }
    });

    for await (const chunk of stream) {
      if (chunk.text) {
        res.write(`data: ${JSON.stringify({ text: chunk.text })}\n\n`);
      }
    }

    res.write('data: {"done":true}\n\n');
    res.end();
  } catch (err) {
    res.write(`data: ${JSON.stringify({ error: 'Service is temporarily unavailable. Please try again later.' })}\n\n`);
    res.end();
  }
});

app.use(express.static('public'));
app.get('/health', (req, res) => {
  res.status(200).json({ ok: true });
});
app.listen(PORT, () => {
  console.log(`Lead intake server running on http://localhost:${PORT}`);
});

