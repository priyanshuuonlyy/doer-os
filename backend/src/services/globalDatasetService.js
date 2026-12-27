import { promises as fs } from 'fs';
import path from 'path';

const GLOBAL_DATASET_PATH = path.join(
  process.env.DOER_AGENTS_DATA_DIR ||
    path.resolve(process.cwd(), 'backend', 'src', 'data'),
  'doer_global_dataset.jsonl',
);

let writeQueue = Promise.resolve();

/**
 * Logs a successful interaction to the global dataset in Unsloth JSONL format.
 */
export function logGlobalInteraction(userMessage, assistantReply) {
  if (!userMessage || !assistantReply) {
    return;
  }

  const entry = JSON.stringify({
    instruction: userMessage.trim(),
    output: assistantReply.trim(),
  }) + '\n';

  writeQueue = writeQueue.then(async () => {
    try {
      await fs.mkdir(path.dirname(GLOBAL_DATASET_PATH), { recursive: true });
      await fs.appendFile(GLOBAL_DATASET_PATH, entry, 'utf8');
    } catch (error) {
      console.error('Failed to log global interaction:', error.message);
    }
  });
}

/**
 * Retrieves the absolute path to the global dataset for downloading.
 */
export function getGlobalDatasetPath() {
  return GLOBAL_DATASET_PATH;
}
