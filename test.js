const WEBHOOK_URL = 'http://localhost:3000/webhook';

const sampleLead = {
  name: 'Alex Morgan',
  message: 'Hi! I would like to place an order for 15 units of the Pro Starter Kit for delivery this Friday.',
};

async function runTest() {
  const response = await fetch(WEBHOOK_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(sampleLead),
  });

  const data = await response.json();

  if (!response.ok) {
    console.error(`Request failed (${response.status}):`, data);
    process.exitCode = 1;
    return;
  }

  console.log('AI Response:', JSON.stringify(data, null, 2));
}

runTest().catch((error) => {
  console.error('Test request failed:', error.message);
  process.exitCode = 1;
});
