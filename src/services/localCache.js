/**
 * Doer OS - Client-side Local Cache Service
 * Manages offline chat log caching using browser IndexedDB storage.
 * Provides a seamless in-memory fallback for non-browser (Node.js test) environments.
 */

class LocalCacheService {
  constructor() {
    this.dbName = 'doer_os_offline_db';
    this.storeName = 'chat_logs';
    this.memoryStoreName = 'memory_cards';
    this.dbVersion = 2;
    this.db = null;

    // Node.js test environment / legacy mock fallback stores
    this.inMemoryStore = new Map();
    this.inMemoryMemoryCards = new Map();
  }

  // Helper to determine if we should use browser IndexedDB
  useIndexedDB() {
    return typeof globalThis !== 'undefined' && globalThis.indexedDB;
  }

  /**
   * Initializes the IndexedDB database and schema.
   */
  init() {
    if (!this.useIndexedDB()) {
      console.log('[LocalCache] IndexedDB not available in current environment. Using in-memory fallback.');
      return Promise.resolve(null);
    }

    return new Promise((resolve, reject) => {
      const request = globalThis.indexedDB.open(this.dbName, this.dbVersion);

      request.onerror = (event) => {
        console.error('[LocalCache] Database failed to open:', event.target.error);
        reject(event.target.error);
      };

      request.onsuccess = (event) => {
        this.db = event.target.result;
        resolve(this.db);
      };

      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(this.storeName)) {
          db.createObjectStore(this.storeName, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(this.memoryStoreName)) {
          db.createObjectStore(this.memoryStoreName, { keyPath: 'id' });
        }
      };
    });
  }

  /**
   * Ensures the database is initialized.
   */
  async ensureDb() {
    if (this.db) return this.db;
    return this.init();
  }

  /**
   * Saves or updates a chat log in the local cache.
   * @param {Object} chatLog - The chat log object to cache.
   */
  async saveChatLog(chatLog) {
    const log = {
      id: chatLog.id || `log_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      messages: chatLog.messages || [],
      timestamp: chatLog.timestamp || new Date().toISOString(),
      syncStatus: chatLog.syncStatus || 'pending',
      ...chatLog
    };

    if (!this.useIndexedDB()) {
      this.inMemoryStore.set(log.id, { ...log });
      return log;
    }

    await this.ensureDb();
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([this.storeName], 'readwrite');
      const store = transaction.objectStore(this.storeName);
      const request = store.put(log);

      request.onsuccess = () => resolve(log);
      request.onerror = (e) => reject(e.target.error);
    });
  }

  /**
   * Retrieves a single chat log by ID.
   * @param {string} id - The chat log ID.
   */
  async getLog(id) {
    if (!this.useIndexedDB()) {
      return this.inMemoryStore.get(id) || null;
    }

    await this.ensureDb();
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([this.storeName], 'readonly');
      const store = transaction.objectStore(this.storeName);
      const request = store.get(id);

      request.onsuccess = () => resolve(request.result || null);
      request.onerror = (e) => reject(e.target.error);
    });
  }

  /**
   * Retrieves all chat logs that are pending synchronization.
   */
  async getPendingLogs() {
    if (!this.useIndexedDB()) {
      return Array.from(this.inMemoryStore.values()).filter(log => log.syncStatus === 'pending');
    }

    await this.ensureDb();
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([this.storeName], 'readonly');
      const store = transaction.objectStore(this.storeName);
      const request = store.getAll();

      request.onsuccess = () => {
        const all = request.result || [];
        resolve(all.filter(log => log.syncStatus === 'pending'));
      };
      request.onerror = (e) => reject(e.target.error);
    });
  }

  /**
   * Retrieves all stored chat logs.
   */
  async getAllLogs() {
    if (!this.useIndexedDB()) {
      return Array.from(this.inMemoryStore.values());
    }

    await this.ensureDb();
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([this.storeName], 'readonly');
      const store = transaction.objectStore(this.storeName);
      const request = store.getAll();

      request.onsuccess = () => resolve(request.result || []);
      request.onerror = (e) => reject(e.target.error);
    });
  }

  /**
   * Updates the synchronization status of a specific chat log.
   * @param {string} id - The chat log ID.
   * @param {string} syncStatus - The status to set ('pending' or 'synced').
   */
  async updateLogStatus(id, syncStatus) {
    if (!this.useIndexedDB()) {
      const log = this.inMemoryStore.get(id);
      if (log) {
        log.syncStatus = syncStatus;
        this.inMemoryStore.set(id, log);
        return log;
      }
      throw new Error(`Log not found: ${id}`);
    }

    await this.ensureDb();
    const log = await this.getLog(id);
    if (!log) {
      throw new Error(`Log not found: ${id}`);
    }
    log.syncStatus = syncStatus;
    return this.saveChatLog(log);
  }

  /**
   * Clears all logs stored in the cache.
   */
  async clearAllLogs() {
    if (!this.useIndexedDB()) {
      this.inMemoryStore.clear();
      return;
    }

    await this.ensureDb();
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([this.storeName], 'readwrite');
      const store = transaction.objectStore(this.storeName);
      const request = store.clear();

      request.onsuccess = () => resolve();
      request.onerror = (e) => reject(e.target.error);
    });
  }

  /**
   * Returns true when IndexedDB has the memory_cards object store ready.
   * Falls back seamlessly to in-memory storage under older mocked IndexedDB instances.
   */
  hasMemoryStore() {
    return Boolean(
      this.useIndexedDB() &&
      this.db &&
      this.db.objectStoreNames &&
      typeof this.db.objectStoreNames.contains === 'function' &&
      this.db.objectStoreNames.contains(this.memoryStoreName),
    );
  }

  /**
   * Saves a visual research memory card (fact paired with optional image URL & source citation).
   */
  async saveMemoryCard(cardInput = {}) {
    const card = {
      id: cardInput.id || `mem_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      topic: `${cardInput.topic || ''}`.trim() || 'Untitled note',
      fact: `${cardInput.fact || ''}`.trim(),
      imageUrl: `${cardInput.imageUrl || ''}`.trim(),
      sourceUrl: `${cardInput.sourceUrl || ''}`.trim(),
      credit: `${cardInput.credit || ''}`.trim(),
      tags: Array.isArray(cardInput.tags) ? cardInput.tags.slice(0, 8) : [],
      createdAt: cardInput.createdAt || new Date().toISOString(),
    };

    if (!this.useIndexedDB()) {
      this.inMemoryMemoryCards.set(card.id, { ...card });
      return card;
    }

    await this.ensureDb();
    if (!this.hasMemoryStore()) {
      this.inMemoryMemoryCards.set(card.id, { ...card });
      return card;
    }

    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([this.memoryStoreName], 'readwrite');
      const store = transaction.objectStore(this.memoryStoreName);
      const request = store.put(card);

      request.onsuccess = () => resolve(card);
      request.onerror = (e) => reject(e.target.error);
    });
  }

  /**
   * Returns all saved visual memory cards, newest first.
   */
  async getAllMemoryCards() {
    let cards;
    if (!this.useIndexedDB()) {
      cards = Array.from(this.inMemoryMemoryCards.values());
    } else {
      await this.ensureDb();
      if (!this.hasMemoryStore()) {
        cards = Array.from(this.inMemoryMemoryCards.values());
      } else {
        cards = await new Promise((resolve, reject) => {
          const transaction = this.db.transaction([this.memoryStoreName], 'readonly');
          const store = transaction.objectStore(this.memoryStoreName);
          const request = store.getAll();

          request.onsuccess = () => resolve(request.result || []);
          request.onerror = (e) => reject(e.target.error);
        });
      }
    }

    return cards.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
  }

  /**
   * Recalls saved visual memory cards matching keywords in topic, fact, or tags.
   */
  async recallMemoryCards(query = '', limit = 5) {
    const all = await this.getAllMemoryCards();
    const cleanQ = `${query || ''}`.trim().toLowerCase();
    const capped = Math.min(20, Math.max(1, Number(limit) || 5));

    if (!cleanQ) {
      return all.slice(0, capped);
    }

    const terms = cleanQ.split(/\s+/).filter((t) => t.length >= 2);
    return all
      .map((card) => {
        const hay = `${card.topic || ''} ${card.fact || ''} ${(card.tags || []).join(' ')}`.toLowerCase();
        const phraseBonus = hay.includes(cleanQ) ? 3 : 0;
        const termHits = terms.reduce((sum, term) => sum + (hay.includes(term) ? 1 : 0), 0);
        return { card, score: phraseBonus + termHits };
      })
      .filter(({ score }) => score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, capped)
      .map(({ card }) => card);
  }

  /**
   * Deletes a visual memory card by ID.
   */
  async deleteMemoryCard(id) {
    if (!id) return false;
    if (!this.useIndexedDB()) {
      return this.inMemoryMemoryCards.delete(id);
    }

    await this.ensureDb();
    if (!this.hasMemoryStore()) {
      return this.inMemoryMemoryCards.delete(id);
    }

    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([this.memoryStoreName], 'readwrite');
      const store = transaction.objectStore(this.memoryStoreName);
      const request = store.delete(id);

      request.onsuccess = () => resolve(true);
      request.onerror = (e) => reject(e.target.error);
    });
  }
}

export const localCache = new LocalCacheService();
export default localCache;
