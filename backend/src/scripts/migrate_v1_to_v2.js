import { promises as fs } from 'fs';
import path from 'path';
import { pool, isDbConnected } from '../config/db.js';

const IDENTITIES_FILE_PATH = path.resolve(
  process.cwd(),
  'backend',
  'src',
  'data',
  'doer_identities.json'
);

const RESEARCHES_FILE_PATH = path.resolve(
  process.cwd(),
  'backend',
  'src',
  'data',
  'doer_researches.json'
);

export async function runMigration() {
  if (!isDbConnected) {
    console.log('Migration skipped: PostgreSQL is not connected.');
    return;
  }

  console.log('Checking database migration records...');
  
  try {
    // Check if we have identities to migrate
    let identities = {};
    try {
      const data = await fs.readFile(IDENTITIES_FILE_PATH, 'utf8');
      identities = JSON.parse(data);
    } catch (err) {
      console.log('No local identities found to migrate.');
    }

    const handles = Object.keys(identities);
    if (handles.length > 0) {
      console.log(`Migrating ${handles.length} identities from JSON file to PostgreSQL...`);
      for (const handle of handles) {
        const val = identities[handle];
        await pool.query(
          `INSERT INTO creator_identities (handle, user_id, interests, energy_tag, social_momentum, orb_blurb, established_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           ON CONFLICT (handle) DO NOTHING`,
          [handle.toLowerCase(), val.userId, val.interests || [], val.energyTag, val.socialMomentum, val.orbBlurb, val.establishedAt]
        );
      }
      console.log('Identities migration completed.');
    }

    // Check if we have researches to migrate
    let researches = [];
    try {
      const data = await fs.readFile(RESEARCHES_FILE_PATH, 'utf8');
      researches = JSON.parse(data);
    } catch (err) {
      console.log('No local researches found to migrate.');
    }

    if (researches.length > 0) {
      console.log(`Migrating ${researches.length} shared researches to PostgreSQL...`);
      for (const res of researches) {
        await pool.query(
          `INSERT INTO shared_researches (id, handle, title, summary, query, shared_at, orbit_color, verification)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           ON CONFLICT (id) DO NOTHING`,
          [res.id, res.handle.toLowerCase(), res.title, res.summary, res.query || '', res.sharedAt, res.orbitColor, JSON.stringify(res.verification)]
        );
      }
      console.log('Researches migration completed.');
    }
  } catch (error) {
    console.error('Migration failed:', error.message);
  }
}
