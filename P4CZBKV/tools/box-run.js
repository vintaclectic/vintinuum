const net = require('net'); const [, , n, cmd] = process.argv; const c = net.connect(`/tmp/look/${n}/box.sock`, () => c.end(cmd)); c.pipe(process.stdout); c.on('error', () => {});
