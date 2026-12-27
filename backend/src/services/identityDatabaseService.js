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

// Memory cache to prevent file read bottlenecks, fully synchronized on writes
let identitiesCache = null;
let ioPromise = null;

let researchesCache = null;
let researchIoPromise = null;

async function loadIdentities() {
  if (identitiesCache) {
    return identitiesCache;
  }

  try {
    const data = await fs.readFile(IDENTITIES_FILE_PATH, 'utf8');
    identitiesCache = JSON.parse(data);
  } catch (error) {
    identitiesCache = {};
  }
  return identitiesCache;
}

async function writeIdentities(identities) {
  identitiesCache = identities;
  const currentIo = ioPromise || Promise.resolve();
  ioPromise = currentIo.then(async () => {
    try {
      await fs.mkdir(path.dirname(IDENTITIES_FILE_PATH), { recursive: true });
      await fs.writeFile(
        IDENTITIES_FILE_PATH,
        JSON.stringify(identities, null, 2),
        'utf8'
      );
    } catch (error) {
      console.error('Failed to write identities to database file:', error.message);
    }
  });
  await ioPromise;
}

export async function getIdentity(handle) {
  const lowerHandle = handle.toLowerCase();
  if (isDbConnected) {
    try {
      const res = await pool.query('SELECT * FROM creator_identities WHERE handle = $1', [lowerHandle]);
      if (res.rows.length > 0) {
        const row = res.rows[0];
        return {
          handle: row.handle,
          userId: row.user_id,
          interests: row.interests || [],
          energyTag: row.energy_tag,
          socialMomentum: row.social_momentum,
          orbBlurb: row.orb_blurb,
          establishedAt: row.established_at,
        };
      }
      return null;
    } catch (error) {
      console.warn('PostgreSQL query error in getIdentity. Falling back to local cache.', error.message);
    }
  }

  const identities = await loadIdentities();
  return identities[lowerHandle] || null;
}

export async function checkHandleAvailable(handle, currentUserId) {
  const lowerHandle = handle.toLowerCase();
  
  // 1. Basic formatting checks
  const regex = /^[a-z0-9_.]+$/;
  if (!handle || handle.length < 3 || !regex.test(handle)) {
    return { available: false, reason: 'Must be 3+ chars, lowercase, numbers, underscores, or periods.' };
  }

  // 2. Reserved handles check
  const reserved = ['admin', 'doer', 'orb', 'assistant', 'root', 'antigravity'];
  if (reserved.includes(lowerHandle)) {
    return { available: false, reason: 'Identity handle already reserved by system.' };
  }

  // 3. Database collision check
  if (isDbConnected) {
    try {
      const res = await pool.query('SELECT * FROM creator_identities WHERE handle = $1', [lowerHandle]);
      if (res.rows.length > 0) {
        const existing = res.rows[0];
        if (existing.user_id === currentUserId) {
          return { available: true, isOwner: true };
        }
        return { available: false, reason: 'Identity handle already registered by another creator.' };
      }
      return { available: true };
    } catch (error) {
      console.warn('PostgreSQL query error in checkHandleAvailable. Falling back to local cache.', error.message);
    }
  }

  const identities = await loadIdentities();
  const existing = identities[lowerHandle];
  
  if (existing) {
    if (existing.userId === currentUserId) {
      return { available: true, isOwner: true };
    }
    return { available: false, reason: 'Identity handle already registered by another creator.' };
  }

  return { available: true };
}

export async function registerIdentity(identityData, currentUserId) {
  const handle = identityData.handle;
  const lowerHandle = handle.toLowerCase();

  const check = await checkHandleAvailable(handle, currentUserId);
  if (!check.available) {
    throw new Error(check.reason);
  }

  const regData = {
    handle: handle,
    userId: currentUserId,
    interests: identityData.interests || [],
    energyTag: identityData.energyTag || 'Digital Spark',
    socialMomentum: identityData.socialMomentum || '100% Kinetic',
    orbBlurb: identityData.orbBlurb || 'Orb presence active.',
    establishedAt: new Date().toISOString()
  };

  if (isDbConnected) {
    try {
      await pool.query(
        `INSERT INTO creator_identities (handle, user_id, interests, energy_tag, social_momentum, orb_blurb, established_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (handle) DO UPDATE 
         SET user_id = EXCLUDED.user_id, interests = EXCLUDED.interests, energy_tag = EXCLUDED.energy_tag, 
             social_momentum = EXCLUDED.social_momentum, orb_blurb = EXCLUDED.orb_blurb, established_at = EXCLUDED.established_at`,
        [lowerHandle, currentUserId, regData.interests, regData.energyTag, regData.socialMomentum, regData.orbBlurb, regData.establishedAt]
      );
      return regData;
    } catch (error) {
      console.warn('PostgreSQL insert error in registerIdentity. Falling back to local files.', error.message);
    }
  }

  const identities = await loadIdentities();
  identities[lowerHandle] = regData;
  await writeIdentities(identities);
  return identities[lowerHandle];
}

export async function getAllIdentities() {
  if (isDbConnected) {
    try {
      const res = await pool.query('SELECT * FROM creator_identities');
      return res.rows.map((row) => ({
        handle: row.handle,
        userId: row.user_id,
        interests: row.interests || [],
        energyTag: row.energy_tag,
        socialMomentum: row.social_momentum,
        orbBlurb: row.orb_blurb,
        establishedAt: row.established_at,
      }));
    } catch (error) {
      console.warn('PostgreSQL query error in getAllIdentities. Falling back to local cache.', error.message);
    }
  }

  const identities = await loadIdentities();
  return Object.values(identities);
}

async function loadResearches() {
  if (researchesCache) {
    return researchesCache;
  }
  try {
    const data = await fs.readFile(RESEARCHES_FILE_PATH, 'utf8');
    researchesCache = JSON.parse(data);
  } catch (error) {
    researchesCache = [];
  }
  return researchesCache;
}

async function writeResearches(researches) {
  researchesCache = researches;
  const currentIo = researchIoPromise || Promise.resolve();
  researchIoPromise = currentIo.then(async () => {
    try {
      await fs.mkdir(path.dirname(RESEARCHES_FILE_PATH), { recursive: true });
      await fs.writeFile(
        RESEARCHES_FILE_PATH,
        JSON.stringify(researches, null, 2),
        'utf8'
      );
    } catch (error) {
      console.error('Failed to write researches to file:', error.message);
    }
  });
  await researchIoPromise;
}

export async function saveResearch(researchData, handle) {
  if (!handle) {
    throw new Error('Creator handle is required to share research.');
  }

  const creator = await getIdentity(handle) || {};
  const newResearch = {
    id: 'res_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
    handle: handle,
    title: researchData.title || 'Untitled Space Research',
    summary: researchData.summary || 'No summary provided.',
    query: researchData.query || '',
    sharedAt: new Date().toISOString(),
    orbitColor: identityDataColor(creator.interests || []),
    verification: researchData.verification || null
  };

  if (isDbConnected) {
    try {
      await pool.query(
        `INSERT INTO shared_researches (id, handle, title, summary, query, shared_at, orbit_color, verification)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [newResearch.id, handle.toLowerCase(), newResearch.title, newResearch.summary, newResearch.query, newResearch.sharedAt, newResearch.orbitColor, JSON.stringify(newResearch.verification)]
      );
      return newResearch;
    } catch (error) {
      console.warn('PostgreSQL insert error in saveResearch. Falling back to local files.', error.message);
    }
  }

  const researches = await loadResearches();
  researches.unshift(newResearch); // Add to the top
  await writeResearches(researches);
  return newResearch;
}

export async function getResearches() {
  if (isDbConnected) {
    try {
      const res = await pool.query('SELECT * FROM shared_researches ORDER BY shared_at DESC');
      return res.rows.map((row) => ({
        id: row.id,
        handle: row.handle,
        title: row.title,
        summary: row.summary,
        query: row.query,
        sharedAt: row.shared_at,
        orbitColor: row.orbit_color,
        verification: row.verification,
      }));
    } catch (error) {
      console.warn('PostgreSQL query error in getResearches. Falling back to local cache.', error.message);
    }
  }

  return await loadResearches();
}

function identityDataColor(interests) {
  if (interests.includes('ai')) return 'violet';
  if (interests.includes('music')) return 'teal';
  if (interests.includes('startups') || interests.includes('coding')) return 'gold';
  return 'red';
}
