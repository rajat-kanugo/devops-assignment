const express = require('express');
const app = express();
const port = process.env.PORT || 3000;

app.use(express.json());

app.get('/', (req, res) => {
  res.json({ message: 'Hello from the app!', status: 'running' });
});

app.get('/health', (req, res) => {
  res.status(200).json({ status: 'healthy', uptime: process.uptime() });
});

app.get('/metrics', (req, res) => {
  // basic prometheus-style text metrics
  const mem = process.memoryUsage();
  res.set('Content-Type', 'text/plain');
  res.send(`
# HELP nodejs_heap_used_bytes Heap memory used
# TYPE nodejs_heap_used_bytes gauge
nodejs_heap_used_bytes ${mem.heapUsed}

# HELP nodejs_uptime_seconds Process uptime
# TYPE nodejs_uptime_seconds counter
nodejs_uptime_seconds ${process.uptime()}
  `.trim());
});

const server = app.listen(port, () => {
  console.log(`App listening on port ${port}`);
});

module.exports = { app, server };
