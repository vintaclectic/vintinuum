// runs inside the review clone: executes one command per connection
const cp = require('child_process'), net = require('net');
net.createServer({ allowHalfOpen: true }, (c) => { let b = ''; c.on('data', (d) => { b += d; }); c.on('end', () => { if (b === 'QUIT') process.exit(0); const q = cp.spawnSync('timeout', ['60', 'bash', '-c', b], { encoding: 'utf8', maxBuffer: 4e6, cwd: '/tmp/p4' }); c.end((q.stdout || '') + (q.stderr || '') + `\n[exit ${q.status}]`); }); }).listen('/tmp/p4/box.sock');
