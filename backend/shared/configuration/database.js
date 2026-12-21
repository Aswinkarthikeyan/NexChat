import mongoose from 'mongoose';
import { env } from './env.js';
import { createLogger } from '../utilities/logger.js';

export const connectDatabase = async (serviceName = 'service') => {
  const log = createLogger(serviceName);

  mongoose.set('strictQuery', true);

  mongoose.connection.on('connected', () => {
    log.info('MongoDB connected successfully');
  });

  mongoose.connection.on('error', (err) => {
    log.error('MongoDB connection error:', err.message);
  });

  mongoose.connection.on('disconnected', () => {
    log.warn('MongoDB disconnected');
  });

  await mongoose.connect(env.mongoUri, {
    autoIndex: true,
    serverSelectionTimeoutMS: 10000,
    maxPoolSize: 20,
  });

  return mongoose.connection;
};

export const disconnectDatabase = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
};

export const getDbStatus = () => {
  const states = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };
  return states[mongoose.connection.readyState] || 'unknown';
};
