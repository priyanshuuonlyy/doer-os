import { createApp } from './app.js';
import { env } from './config/env.js';
import { setupVoiceWebSocket } from './routes/voiceProxyRouter.js';

const port = env.port;
const app = createApp();

const server = app.listen(port, () => {
  console.log(`Doer API listening on http://localhost:${port}`);
});

setupVoiceWebSocket(server);
