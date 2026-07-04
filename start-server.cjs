const { createServer } = require('http');
const { spawn } = require('child_process');

const PORT = 3000;
let nextProcess = null;

function startNext() {
  nextProcess = spawn('npx', ['next', 'start', '-p', '3001', '-H', '0.0.0.0'], {
    stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env, NODE_ENV: 'production', PORT: '3001' }
  });
  
  nextProcess.stdout.on('data', (data) => {
    console.log('[NEXT]', data.toString());
  });
  
  nextProcess.stderr.on('data', (data) => {
    console.error('[NEXT-ERR]', data.toString());
  });
  
  nextProcess.on('close', (code) => {
    console.log(`Next.js exited with code ${code}, restarting...`);
    setTimeout(startNext, 1000);
  });
}

startNext();

// Create a proxy server on port 3000
const server = createServer((req, res) => {
  const options = {
    hostname: '127.0.0.1',
    port: 3001,
    path: req.url,
    method: req.method,
    headers: req.headers,
  };
  
  const proxyReq = require('http').request(options, (proxyRes) => {
    res.writeHead(proxyRes.statusCode, proxyRes.headers);
    proxyRes.pipe(res);
  });
  
  proxyReq.on('error', (e) => {
    res.writeHead(502, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Backend not ready', detail: e.message }));
  });
  
  req.pipe(proxyReq);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Proxy listening on port ${PORT}`);
});
