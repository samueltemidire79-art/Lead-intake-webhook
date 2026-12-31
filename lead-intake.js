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
  const { name, message } = req.body ?? {};

  if (typeof message !== 'string' || !message.trim()) {
    return res.status(400).json({ error: 'Request body must include a non-empty "message".' });
  }

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash',
      system_instruction:
        'You are a customer lead-intake assistant. Classify the message into exactly one of "Order", "Question", or "Complaint", extract the customer\'s name (from the provided name or the message itself, defaulting to "Customer" if unknown), and write a polite 1-sentence reply.',
      input: `Provided name: ${typeof name === 'string' && name.trim() ? name.trim() : 'Not provided'}\nMessage: ${message.trim()}`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            category: {
              type: 'string',
              enum: ['Order', 'Question', 'Complaint'],
            },
            customerName: {
              type: 'string',
            },
            reply: {
              type: 'string',
            },
          },
          required: ['category', 'customerName', 'reply'],
        },
      },
    });

    const data = JSON.parse(interaction.output_text);
    return res.json(data);
  } catch (error) {
    console.error('Webhook processing error:', error);
    return res.status(500).json({
      error: error?.message || 'Failed to process lead intake request.',
    });
  }
});

app.use(express.static('public'));
app.listen(PORT, () => {
  console.log(`Lead intake server running on http://localhost:${PORT}`);
});
