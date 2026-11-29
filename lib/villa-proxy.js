'use strict';
// Forwards shreedash.com/villa-agent/* to the villa lead agent app hosted elsewhere (e.g. Render).
// Turned on only when VILLA_AGENT_URL is set, so the website is unchanged without it.
const http = require('http');
const https = require('https');

const PREFIX = '/villa-agent';

function villaProxy(targetUrl) {
  const target = new URL(targetUrl);
  const client = target.protocol === 'https:' ? https : http;
  const basePath = target.pathname.replace(/\/$/, '');

  return (req, res, next) => {
    if (req.path !== PREFIX && !req.path.startsWith(PREFIX + '/')) return next();
    const headers = { ...req.headers, host: target.host };
    headers['x-forwarded-host'] = req.headers.host || '';
    headers['x-forwarded-proto'] = req.protocol;
    headers['x-forwarded-for'] = [req.headers['x-forwarded-for'], req.socket.remoteAddress].filter(Boolean).join(', ');
    const upstream = client.request({
      protocol: target.protocol, hostname: target.hostname, port: target.port || undefined,
      method: req.method, path: basePath + req.originalUrl, headers, timeout: 60000
    }, up => {
      res.writeHead(up.statusCode || 502, up.headers);
      up.pipe(res);
    });
    upstream.on('timeout', () => upstream.destroy(new Error('upstream timeout')));
    upstream.on('error', err => {
      console.error('villa-agent proxy error:', err.message);
      if (!res.headersSent) res.status(502).type('text').send('The villa agent is not reachable right now.');
      else res.end();
    });
    req.pipe(upstream); // raw body is streamed untouched (this runs before the body parsers)
  };
}

module.exports = { villaProxy, PREFIX };
