// Runs before `npm run dev` / `npm run demo`: warns when another program (an older dev server still
// running in another window, or another service such as a database configured on that port) already
// listens on the port. On Windows two programs can hold the
// same port at once; the browser then reaches the old one and shows "connection reset".
// Warning only: `npm run dev -- -p <other port>` keeps working. Port: PORT, else 3000.
import { connect } from 'node:net';

const port = Number(process.env.PORT ?? 3000);
const inUse = await new Promise<boolean>((resolve) => {
  const s = connect({ host: '127.0.0.1', port });
  const done = (v: boolean) => { s.destroy(); resolve(v); };
  s.once('connect', () => done(true));
  s.once('error', () => done(false));
  s.setTimeout(1000, () => done(false));
});
if (inUse) {
  const find = process.platform === 'win32'
    ? `netstat -ano | findstr :${port}   (then: Stop-Process -Id <number from the last column>)`
    : `lsof -i :${port}   (then: kill <PID>)`;
  console.warn([
    '',
    `!! Port ${port} is already in use by another program: an older dev server still running, or another`,
    `!! service set to this port (e.g. a PostgreSQL installed with port ${port}).`,
    `!! The browser may reach that one instead ("connection reset"). Stop it first:`,
    `!!   ${find}`,
    `!! or use another port: npm run dev -- -p ${port + 1}`,
    '',
  ].join('\n'));
}
