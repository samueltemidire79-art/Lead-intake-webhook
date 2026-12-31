import 'dotenv/config';
import express from 'express';
import { GoogleGenAI } from '@google/genai';

const app = express();
app.use(express.json());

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

app.get('/', (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <title>Lead Intake AI Tester</title>
      <style>
        body { font-family: system-ui, sans-serif; max-width: 460px; margin: 40px auto; padding: 0 16px; background: #0f172a; color: #f8fafc; }
        h2 { margin-bottom: 4px; }
        p.sub { color: #94a3b8; font-size: 14px; margin-top: 0; }
        label { display: block; margin-top: 14px; font-size: 14px; font-weight: 600; }
        input, textarea { width: 100%; padding: 10px; margin-top: 6px; border-radius: 8px; border: 1px solid #334155; background: #1e293b; color: #f8fafc; box-sizing: border-box; font-size: 15px; }
        button { width: 100%; margin-top: 18px; padding: 12px; border: none; border-radius: 8px; background: #3b82f6; color: white; font-size: 16px; font-weight: 600; cursor: pointer; }
        button:disabled { opacity: 0.6; cursor: not-allowed; }
        #result { margin-top: 20px; padding: 14px; border-radius: 8px; background: #1e293b; border: 1px solid #334155; display: none; white-space: pre-wrap; }
        .tag { display: inline-block; padding: 2px 8px; border-radius: 999px; background: #0284c7; font-size: 12px; margin-bottom: 8px; }
      </style>
    </head>
    <body>
      <h2>Lead Intake Assistant</h2>
      <p class="sub">Send a test message and see how the AI classifies & replies.</p>

      <form id="leadForm">
        <label for="name">Name</label>
        <input id="name" type="text" placeholder="e.g. Alex Morgan" required />

        <label for="message">Message</label>
        <textarea id="message" rows="4" placeholder="e.g. I want to order 5 units for delivery on Friday." required></textarea>

        <button id="sendBtn" type="submit">Send Message</button>
      </form>

      <div id="result"></div>

      <script>
        const form = document.getElementById('leadForm');
        const btn = document.getElementById('sendBtn');
        const result = document.getElementById('result');

        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          btn.disabled = true;
          btn.textContent = 'Thinking...';
          result.style.display = 'block';
          result.textContent = 'Waiting for AI response...';

          try {
            const res = await fetch('/webhook', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                name: document.getElementById('name').value,
                message: document.getElementById('message').value
              })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Request failed');

            result.innerHTML = '';
            const badge = document.createElement('div');
            badge.className = 'tag';
            badge.textContent = data.category || 'Result';
            result.appendChild(badge);

            const body = document.createElement('div');
            body.textContent = data.reply || JSON.stringify(data, null, 2);
            result.appendChild(body);
          } catch (err) {
            result.textContent = 'Error: ' + err.message;
          } finally {
            btn.disabled = false;
            btn.textContent = 'Send Message';
          }
        });
      </script>
    </body>
    </html>
  `);
});
app.listen(PORT, () => {
  console.log(`Lead intake server running on http://localhost:${PORT}`);
});
