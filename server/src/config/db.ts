import mongoose from 'mongoose';
import dns from 'dns';

// Force Node.js to use Google DNS — local router DNS often doesn't support
// MongoDB Atlas SRV record lookups which causes querySrv ECONNREFUSED.
dns.setServers(['8.8.8.8', '8.8.4.4', '1.1.1.1']);

const MAX_RETRIES   = 5;
const RETRY_DELAY_MS = 5000;

export const connectDB = async (): Promise<void> => {
  let attempt = 0;

  while (attempt < MAX_RETRIES) {
    attempt++;
    try {
      const conn = await mongoose.connect(process.env.MONGO_URI || '', {
        serverSelectionTimeoutMS: 10_000, // give Atlas 10s to respond per attempt
      });
      console.log(`[db] MongoDB Connected: ${conn.connection.host}`);
      return;
    } catch (error) {
      const msg = (error as Error).message;
      console.error(`[db] Connection attempt ${attempt}/${MAX_RETRIES} failed: ${msg}`);

      if (attempt >= MAX_RETRIES) {
        console.error('[db] Max retries reached. Running without database — API calls that require MongoDB will return errors.');
        // Do NOT call process.exit() — keep the server alive so the developer
        // can fix the Atlas IP whitelist without restarting nodemon manually.
        return;
      }

      console.log(`[db] Retrying in ${RETRY_DELAY_MS / 1000}s…`);
      await new Promise(resolve => setTimeout(resolve, RETRY_DELAY_MS));
    }
  }
};
