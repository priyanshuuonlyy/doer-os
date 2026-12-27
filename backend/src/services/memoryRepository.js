/**
 * Doer OS Memory Repository
 * Integrates pgvector operations, hybrid retrieval, and thread management queries.
 */
import { pool } from '../config/db.js';

/**
 * Creates a new user profile
 */
export async function createUser(userId, name = 'Default User') {
  const query = `
    INSERT INTO users (user_id, name)
    VALUES ($1, $2)
    ON CONFLICT (user_id) DO NOTHING
    RETURNING *;
  `;
  const result = await pool.query(query, [userId, name]);
  return result.rows[0] ?? { user_id: userId, name };
}

/**
 * Creates a new chat thread for user
 */
export async function createThread(userId, title = 'New Conversation') {
  const query = `
    INSERT INTO threads (user_id, title)
    VALUES ($1, $2)
    RETURNING *;
  `;
  const result = await pool.query(query, [userId, title]);
  return result.rows[0];
}

/**
 * Appends a message to a thread
 */
export async function saveMessage(threadId, role, content) {
  const query = `
    INSERT INTO messages (thread_id, role, content)
    VALUES ($1, $2, $3)
    RETURNING *;
  `;
  const result = await pool.query(query, [threadId, role, content]);
  return result.rows[0];
}

/**
 * Inserts a semantic vector memory
 */
export async function saveMemory({ userId, content, embedding, category = 'general', importance = 5 }) {
  const query = `
    INSERT INTO memories (user_id, content, embedding, category, importance)
    VALUES ($1, $2, $3::vector, $4, $5)
    RETURNING *;
  `;
  // Format vector array to PostgreSQL string format if passed as Array
  const vectorStr = Array.isArray(embedding) ? `[${embedding.join(',')}]` : embedding;

  const result = await pool.query(query, [userId, content, vectorStr, category, importance]);
  return result.rows[0];
}

/**
 * Executes Hybrid Memory Search (Dense Vector Cosine + Sparse Keyword BM25)
 * @param {object} params { userId, queryText, embedding, alpha, limit }
 * alpha: Weight for vector search (0.0 - 1.0)
 */
export async function getHybridMemories({ userId, queryText, embedding, alpha = 0.7, limit = 5 }) {
  // Safe validation
  if (!queryText?.trim()) return [];
  
  const vectorStr = Array.isArray(embedding) ? `[${embedding.join(',')}]` : embedding;

  const query = `
    WITH dense_search AS (
      SELECT 
        memory_id, 
        content, 
        category,
        importance,
        -- Cosine distance output ranges [0, 2]. 
        -- We convert distance to similarity score: 1 - (distance / 2)
        1.0 - ((embedding <=> $2::vector) / 2.0) AS dense_score
      FROM memories
      WHERE user_id = $1 AND embedding IS NOT NULL
    ),
    sparse_search AS (
      SELECT 
        memory_id,
        content,
        -- Convert standard text search ranking to score (0 - 1)
        ts_rank_cd(to_tsvector('english', content), plainto_tsquery('english', $3)) AS sparse_score
      FROM memories
      WHERE user_id = $1
    )
    SELECT 
      d.memory_id,
      d.content,
      d.category,
      d.importance,
      d.dense_score,
      COALESCE(s.sparse_score, 0.0) AS sparse_score,
      -- Hybrid Score weighted by alpha
      (($4 * d.dense_score) + ((1.0 - $4) * COALESCE(s.sparse_score, 0.0))) AS hybrid_score
    FROM dense_search d
    LEFT JOIN sparse_search s ON d.memory_id = s.memory_id
    ORDER BY hybrid_score DESC
    LIMIT $5;
  `;

  const result = await pool.query(query, [userId, vectorStr, queryText, alpha, limit]);
  return result.rows;
}
