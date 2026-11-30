import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

let memoryReplSet = null;

/**
 * Connect to MongoDB using Mongoose.
 * Attempts connection to the configured MONGO_URI first.
 * If unreachable (e.g. no local service running), seamlessly falls back
 * to an in-memory MongoDB replica set with automatic initial seeding.
 */
export const connectDB = async () => {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  // 1. Try external / local MongoDB URI
  try {
    const conn = await mongoose.connect(env.MONGO_URI, {
      autoIndex: true,
      serverSelectionTimeoutMS: 2000,
    });

    logger.info(`MongoDB connected successfully: ${conn.connection.host}/${conn.connection.name}`);
    return conn;
  } catch (initialErr) {
    logger.warn(`Could not connect to MongoDB at ${env.MONGO_URI}: ${initialErr.message}`);
    logger.info('Initializing embedded MongoDB replica set for local development...');

    // 2. Fall back to embedded in-memory replica set
    try {
      const { MongoMemoryReplSet } = await import('mongodb-memory-server');
      memoryReplSet = await MongoMemoryReplSet.create({
        replSet: { count: 1, storageEngine: 'wiredTiger' },
      });
      const memoryUri = memoryReplSet.getUri('ecommerce_inventory');
      logger.info(`Embedded MongoDB replica set active at ${memoryUri}`);

      const conn = await mongoose.connect(memoryUri, {
        autoIndex: true,
      });

      logger.info(`MongoDB connected successfully: ${conn.connection.host}/${conn.connection.name}`);

      // 3. Auto-seed if database is fresh
      try {
        const { User } = await import('../models/User.js');
        const userCount = await User.countDocuments();
        if (userCount === 0) {
          logger.info('Fresh database detected. Auto-seeding initial users, categories, and products...');
          const { seedDatabase } = await import('../seed/seed.js');
          await seedDatabase({ shouldDisconnect: false });
        }
      } catch (seedErr) {
        logger.warn(`Auto-seeding encountered non-critical error: ${seedErr.message}`);
      }

      return conn;
    } catch (memErr) {
      logger.error(`Fatal: Failed to start embedded MongoDB: ${memErr.message}`);
      process.exit(1);
    }
  }
};

// Listen for connection lifecycle events
mongoose.connection.on('disconnected', () => {
  logger.warn('MongoDB disconnected');
});

mongoose.connection.on('error', (err) => {
  logger.error(`MongoDB connection error: ${err.message}`);
});

/**
 * Graceful database disconnect
 */
export const disconnectDB = async () => {
  try {
    await mongoose.connection.close();
    if (memoryReplSet) {
      await memoryReplSet.stop();
      memoryReplSet = null;
    }
    logger.info('MongoDB connection closed');
  } catch (error) {
    logger.error(`Error closing MongoDB connection: ${error.message}`);
  }
};
