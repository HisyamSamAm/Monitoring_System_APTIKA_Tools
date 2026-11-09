// Logger console ringan (untuk log aplikasi). Baileys memakai pino terpisah di index.js.
const LEVELS = { debug: 10, info: 20, warn: 30, error: 40, silent: 99 };

export function createLogger(level = 'info', sink = console) {
  const threshold = LEVELS[level] ?? LEVELS.info;
  const stamp = () =>
    new Date().toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour12: false }).replace(/:/g, '.');
  const make = (name, fn) => (...args) => {
    if (LEVELS[name] >= threshold) fn.call(sink, `[${stamp()}] ${name.toUpperCase().padEnd(5)}`, ...args);
  };
  const logger = {
    debug: make('debug', sink.debug ?? sink.log),
    info: make('info', sink.log),
    warn: make('warn', sink.warn ?? sink.log),
    error: make('error', sink.error ?? sink.log),
    child: () => logger,
  };
  return logger;
}
