/**
 * Doer OS - Multi-Device Synchronization & CRDT Broker
 * Client-side state merging manager using Conflict-Free Replicated Data Types (CRDTs).
 */

/**
 * 1. NoteCRDT: Replicated Growable Array (RGA) sequence CRDT for collaborative note editing and histories.
 * Also uses Last-Write-Wins (LWW) for metadata like title.
 */
export class NoteCRDT {
  constructor(noteId, deviceId, initialState = null) {
    this.noteId = noteId;
    this.deviceId = deviceId;
    this.clock = 0;
    this.elements = new Map(); // id (string) -> element object
    this.metadata = {
      title: '',
      titleUpdatedAt: 0,
      titleDeviceId: ''
    };

    if (initialState) {
      this.importState(initialState);
    }
  }

  /**
   * Helper to parse an element ID string into logical clock and deviceId.
   * Format is "clock@deviceId".
   */
  parseId(id) {
    if (!id) return [0, ''];
    const index = id.indexOf('@');
    if (index === -1) return [0, id];
    return [parseInt(id.slice(0, index), 10), id.slice(index + 1)];
  }

  /**
   * Reconstructs elements in their logical order, including deleted ones (tombstones).
   */
  getOrderedElements() {
    const children = new Map();
    for (const el of this.elements.values()) {
      const key = el.originId || 'head';
      if (!children.has(key)) {
        children.set(key, []);
      }
      children.get(key).push(el);
    }

    // Sort siblings for deterministic traversal:
    // Sibling elements with the same originId are sorted:
    // 1. By logical clock descending
    // 2. By deviceId lexicographically descending (tie-breaker)
    for (const list of children.values()) {
      list.sort((a, b) => {
        const [clockA, devA] = this.parseId(a.id);
        const [clockB, devB] = this.parseId(b.id);
        if (clockA !== clockB) {
          return clockB - clockA;
        }
        return devB > devA ? 1 : -1;
      });
    }

    const result = [];
    const visit = (id) => {
      const list = children.get(id);
      if (list) {
        for (const child of list) {
          result.push(child);
          visit(child.id);
        }
      }
    };
    visit('head');
    return result;
  }

  /**
   * Returns visible (non-deleted) elements in logical order.
   */
  getVisibleElements() {
    return this.getOrderedElements().filter(el => !el.deleted);
  }

  /**
   * Reconstructs the current text content of the note.
   */
  getText() {
    return this.getVisibleElements().map(el => el.value).join('');
  }

  /**
   * Reconstructs note text content at a specific point in time (physical timestamp T).
   * Useful for history scrubbing and timeline navigation.
   */
  getTextAt(timestamp) {
    const ordered = this.getOrderedElements();
    const historicalElements = ordered.filter(el => {
      // Must be inserted at or before target timestamp
      if (el.timestamp > timestamp) return false;
      // Must not be deleted, or was deleted after target timestamp
      if (el.deleted && el.deletedAt <= timestamp) return false;
      return true;
    });
    return historicalElements.map(el => el.value).join('');
  }

  /**
   * Inserts text at the given character index.
   */
  insertText(index, text) {
    const visible = this.getVisibleElements();
    if (index < 0 || index > visible.length) {
      throw new Error('Index out of bounds');
    }

    let originId = null;
    if (index > 0) {
      originId = visible[index - 1].id;
    }

    // Insert character by character to maintain fine-grained causality
    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      this.clock++;
      const id = `${this.clock}@${this.deviceId}`;
      const element = {
        id,
        value: char,
        originId,
        timestamp: Date.now(),
        deleted: false,
        deletedAt: null
      };
      this.elements.set(id, element);
      originId = id; // causality chains next character to this one
    }
  }

  /**
   * Deletes characters from the given index.
   */
  deleteText(index, length = 1) {
    const visible = this.getVisibleElements();
    if (index < 0 || index + length > visible.length) {
      throw new Error('Index out of bounds');
    }

    const now = Date.now();
    for (let i = 0; i < length; i++) {
      const el = visible[index + i];
      const element = this.elements.get(el.id);
      if (element) {
        element.deleted = true;
        element.deletedAt = now;
      }
    }
  }

  /**
   * Sets the title of the note using LWW conflict resolution.
   */
  setTitle(title) {
    const now = Date.now();
    this.metadata.title = title;
    this.metadata.titleUpdatedAt = now;
    this.metadata.titleDeviceId = this.deviceId;
  }

  /**
   * Gets the current title of the note.
   */
  getTitle() {
    return this.metadata.title;
  }

  /**
   * Exports the internal state for serialization.
   */
  exportState() {
    return {
      noteId: this.noteId,
      clock: this.clock,
      elements: Array.from(this.elements.values()),
      metadata: { ...this.metadata }
    };
  }

  /**
   * Imports external state and merges it.
   */
  importState(state) {
    if (!state) return;
    this.clock = Math.max(this.clock, state.clock || 0);

    if (state.elements) {
      for (const el of state.elements) {
        const existing = this.elements.get(el.id);
        if (!existing) {
          this.elements.set(el.id, { ...el });
        } else {
          // If remote indicates a deletion, apply it (tombstone is permanent)
          if (el.deleted && !existing.deleted) {
            existing.deleted = true;
            existing.deletedAt = el.deletedAt;
          } else if (el.deleted && existing.deleted) {
            // Keep earliest deletion timestamp if both deleted
            existing.deletedAt = Math.min(existing.deletedAt || Infinity, el.deletedAt || Infinity);
          }
          // Merge metadata/timestamps
          existing.timestamp = Math.max(existing.timestamp, el.timestamp);
        }
      }
    }

    if (state.metadata) {
      const remoteMeta = state.metadata;
      let applyRemote = false;

      if (remoteMeta.titleUpdatedAt > this.metadata.titleUpdatedAt) {
        applyRemote = true;
      } else if (remoteMeta.titleUpdatedAt === this.metadata.titleUpdatedAt) {
        // Tie-breaker
        if (remoteMeta.titleDeviceId > this.metadata.titleDeviceId) {
          applyRemote = true;
        }
      }

      if (applyRemote) {
        this.metadata.title = remoteMeta.title;
        this.metadata.titleUpdatedAt = remoteMeta.titleUpdatedAt;
        this.metadata.titleDeviceId = remoteMeta.titleDeviceId;
      }
    }
  }

  /**
   * Merges another NoteCRDT instance or its exported state.
   */
  merge(other) {
    const otherState = other instanceof NoteCRDT ? other.exportState() : other;
    this.importState(otherState);
  }
}

/**
 * 2. WidgetPositionsCRDT: LWW-Map (Last-Write-Wins Map) for dashboard widget layouts.
 */
export class WidgetPositionsCRDT {
  constructor(deviceId, initialState = null) {
    this.deviceId = deviceId;
    this.widgets = new Map(); // widgetId -> widget details with update metadata

    if (initialState) {
      this.importState(initialState);
    }
  }

  /**
   * Adds or updates a widget position.
   */
  updateWidget(widgetId, x, y, w, h) {
    const now = Date.now();
    this.widgets.set(widgetId, {
      id: widgetId,
      x,
      y,
      w,
      h,
      updatedAt: now,
      deviceId: this.deviceId,
      deleted: false,
      deletedAt: null
    });
  }

  /**
   * Marks a widget as deleted.
   */
  deleteWidget(widgetId) {
    const now = Date.now();
    const existing = this.widgets.get(widgetId);
    this.widgets.set(widgetId, {
      id: widgetId,
      x: existing ? existing.x : 0,
      y: existing ? existing.y : 0,
      w: existing ? existing.w : 0,
      h: existing ? existing.h : 0,
      updatedAt: now,
      deviceId: this.deviceId,
      deleted: true,
      deletedAt: now
    });
  }

  /**
   * Gets list of all active (non-deleted) widgets.
   */
  getWidgets() {
    const active = [];
    for (const w of this.widgets.values()) {
      if (!w.deleted) {
        active.push({
          id: w.id,
          x: w.x,
          y: w.y,
          w: w.w,
          h: w.h
        });
      }
    }
    return active;
  }

  /**
   * Exports state for serialization.
   */
  exportState() {
    return Array.from(this.widgets.values());
  }

  /**
   * Imports and merges widget layout state.
   */
  importState(state) {
    if (!Array.isArray(state)) return;
    for (const remote of state) {
      const existing = this.widgets.get(remote.id);
      if (!existing) {
        this.widgets.set(remote.id, { ...remote });
      } else {
        // Last-Write-Wins based on updatedAt timestamp
        let applyRemote = false;
        if (remote.updatedAt > existing.updatedAt) {
          applyRemote = true;
        } else if (remote.updatedAt === existing.updatedAt) {
          // Tie-break with deviceId
          if (remote.deviceId > existing.deviceId) {
            applyRemote = true;
          }
        }

        if (applyRemote) {
          this.widgets.set(remote.id, { ...remote });
        }
      }
    }
  }

  /**
   * Merges another WidgetPositionsCRDT instance or its state.
   */
  merge(other) {
    const otherState = other instanceof WidgetPositionsCRDT ? other.exportState() : other;
    this.importState(otherState);
  }
}

/**
 * 3. TabLayoutCRDT: Handles dashboard active tab and visibility/ordering of tabs.
 */
export class TabLayoutCRDT {
  constructor(deviceId, initialState = null) {
    this.deviceId = deviceId;
    this.tabs = new Map(); // tabId -> tab details
    this.activeTab = {
      value: '',
      updatedAt: 0,
      deviceId: ''
    };

    if (initialState) {
      this.importState(initialState);
    }
  }

  /**
   * Configures a tab order and visibility.
   */
  updateTab(tabId, order, visible = true) {
    const now = Date.now();
    this.tabs.set(tabId, {
      id: tabId,
      order,
      visible,
      updatedAt: now,
      deviceId: this.deviceId
    });
  }

  /**
   * Sets active tab.
   */
  setActiveTab(tabId) {
    const now = Date.now();
    this.activeTab = {
      value: tabId,
      updatedAt: now,
      deviceId: this.deviceId
    };
  }

  /**
   * Gets list of visible tabs sorted by order, and the active tab.
   */
  getLayout() {
    const activeTabs = Array.from(this.tabs.values())
      .filter(t => t.visible)
      .sort((a, b) => {
        if (a.order !== b.order) {
          return a.order - b.order;
        }
        return a.id > b.id ? 1 : -1;
      });

    return {
      tabs: activeTabs.map(t => ({ id: t.id, order: t.order })),
      activeTab: this.activeTab.value
    };
  }

  /**
   * Exports state for serialization.
   */
  exportState() {
    return {
      tabs: Array.from(this.tabs.values()),
      activeTab: { ...this.activeTab }
    };
  }

  /**
   * Imports layout state.
   */
  importState(state) {
    if (!state) return;
    if (Array.isArray(state.tabs)) {
      for (const remote of state.tabs) {
        const existing = this.tabs.get(remote.id);
        if (!existing) {
          this.tabs.set(remote.id, { ...remote });
        } else {
          let applyRemote = false;
          if (remote.updatedAt > existing.updatedAt) {
            applyRemote = true;
          } else if (remote.updatedAt === existing.updatedAt) {
            if (remote.deviceId > existing.deviceId) {
              applyRemote = true;
            }
          }
          if (applyRemote) {
            this.tabs.set(remote.id, { ...remote });
          }
        }
      }
    }

    if (state.activeTab) {
      const remoteActive = state.activeTab;
      let applyRemote = false;
      if (remoteActive.updatedAt > this.activeTab.updatedAt) {
        applyRemote = true;
      } else if (remoteActive.updatedAt === this.activeTab.updatedAt) {
        if (remoteActive.deviceId > this.activeTab.deviceId) {
          applyRemote = true;
        }
      }
      if (applyRemote) {
        this.activeTab = { ...remoteActive };
      }
    }
  }

  /**
   * Merges another TabLayoutCRDT instance or state.
   */
  merge(other) {
    const otherState = other instanceof TabLayoutCRDT ? other.exportState() : other;
    this.importState(otherState);
  }
}

/**
 * 4. CrdtSyncManager: Integrates and brokers updates for notes, widgets, and layout.
 */
export class CrdtSyncManager {
  constructor(deviceId) {
    this.deviceId = deviceId;
    this.tabLayout = new TabLayoutCRDT(deviceId);
    this.widgets = new WidgetPositionsCRDT(deviceId);
    this.notes = new Map(); // noteId -> NoteCRDT
  }

  /**
   * Retrieves a NoteCRDT by ID. Lazily instantiates it if not present.
   */
  getNote(noteId) {
    if (!this.notes.has(noteId)) {
      this.notes.set(noteId, new NoteCRDT(noteId, this.deviceId));
    }
    return this.notes.get(noteId);
  }

  /**
   * Exports full client-side state snapshot.
   */
  exportState() {
    const notesState = {};
    for (const [noteId, note] of this.notes.entries()) {
      notesState[noteId] = note.exportState();
    }

    return {
      deviceId: this.deviceId,
      tabLayout: this.tabLayout.exportState(),
      widgets: this.widgets.exportState(),
      notes: notesState
    };
  }

  /**
   * Imports external state snapshot and merges it locally.
   */
  importState(state) {
    if (!state) return;

    if (state.tabLayout) {
      this.tabLayout.importState(state.tabLayout);
    }
    if (state.widgets) {
      this.widgets.importState(state.widgets);
    }
    if (state.notes) {
      for (const [noteId, remoteNoteState] of Object.entries(state.notes)) {
        const localNote = this.getNote(noteId);
        localNote.importState(remoteNoteState);
      }
    }
  }

  /**
   * Merges another CrdtSyncManager or exported snapshot state.
   */
  merge(remoteState) {
    this.importState(remoteState);
  }
}
