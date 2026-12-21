const formatTime = () => new Date().toISOString();

export const createLogger = (service = 'howdy') => ({
  info: (...args) => console.log(`[${formatTime()}] [${service.toUpperCase()}] INFO:`, ...args),
  warn: (...args) => console.warn(`[${formatTime()}] [${service.toUpperCase()}] WARN:`, ...args),
  error: (...args) => console.error(`[${formatTime()}] [${service.toUpperCase()}] ERROR:`, ...args),
  debug: (...args) => {
    if (process.env.NODE_ENV !== 'production') {
      console.log(`[${formatTime()}] [${service.toUpperCase()}] DEBUG:`, ...args);
    }
  },
});
