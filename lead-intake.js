import 'dotenv/config';
import express from 'express';
import { GoogleGenAI } from '@google/genai';

const app = express();
app.use(express.json());
app.use(express.static('public'));

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

const PORT = process.env.PORT || 3000;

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

    const stream = await ai.models.generateContentStream({
      model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
      contents: [{ role: 'user', parts }],
      config: {
        systemInstruction: 'Classify lead briefly. Reply in 2-4 short sentences.',
        maxOutputTokens: 220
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
    res.write(`data: ${JSON.stringify({ error: err.message })}\n\n`);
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
