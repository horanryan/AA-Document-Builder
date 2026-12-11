'use strict';

const DB_NAME = 'absolute-precon-offline-v2';
// Version 2 adds a non-unique jobId index to the photos store. The upgrade only adds the
// index; it never rewrites, moves, or deletes saved jobs or photos.
const DB_VERSION = 2;
let dbPromise;
let dbConnection;
/* Open IndexedDB, upgrading it to DB_VERSION when needed. If the upgrade cannot run,
   open the database at whatever version it already has so saved drafts stay reachable. */
async function initDb() {
  if (!dbPromise) {
    dbPromise = openDb(DB_VERSION)
      .catch(err => {
        console.warn('IndexedDB upgrade failed; opening existing database as-is', err);
        return openDb();
      })
      .catch(err => {
        dbPromise = null;
        throw err;
      });
  }
  await dbPromise;
}

/* Open the database at a specific version, or at its current version when none is given. */
function openDb(version) {
  return new Promise((resolve, reject) => {
    const req = version ? indexedDB.open(DB_NAME, version) : indexedDB.open(DB_NAME);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('jobs')) db.createObjectStore('jobs', { keyPath: 'id' });
      const photos = db.objectStoreNames.contains('photos')
        ? req.transaction.objectStore('photos')
        : db.createObjectStore('photos', { keyPath: 'id' });
      if (!photos.indexNames.contains('jobId')) photos.createIndex('jobId', 'jobId', { unique: false });
    };
    req.onblocked = () => console.warn('IndexedDB upgrade is waiting for another open tab of this app to close.');
    req.onsuccess = () => {
      const connection = req.result;
      dbConnection = connection;
      connection.onclose = () => {
        if (dbConnection !== connection) return;
        dbConnection = null;
        dbPromise = null;
      };
      connection.onversionchange = () => connection.close();
      resolve(connection);
    };
    req.onerror = () => reject(req.error);
  });
}

/* Read one job's photos through the jobId index, falling back to a full scan
   if the index is unavailable (for example, if the upgrade could not run). */
async function getPhotosForJob(jobId) {
  return readStore(
    'photos',
    store => store.indexNames.contains('jobId') ? store.index('jobId').getAll(jobId) : store.getAll(),
    result => (result || []).filter(photo => photo.jobId === jobId)
  );
}

/* Small helper wrapper for IndexedDB transactions */
async function txStore(storeName, mode, callback) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await initDb();
      const db = await dbPromise;
      return await new Promise((resolve, reject) => {
        let tx;
        try {
          tx = db.transaction(storeName, mode);
          const store = tx.objectStore(storeName);
          let result;
          tx.oncomplete = () => resolve(result);
          tx.onabort = tx.onerror = () => reject(tx.error || new Error(`IndexedDB transaction failed for ${storeName}`));
          result = callback(store);
        } catch (err) {
          reject(err);
        }
      });
    } catch (err) {
      if (attempt === 0 && (err.name === 'InvalidStateError' || /connection is closing/i.test(err.message || ''))) {
        dbConnection = null;
        dbPromise = null;
        continue;
      }
      throw err;
    }
  }
}

/* Insert or replace one record in a named store. */
async function putStore(storeName, value) { return txStore(storeName, 'readwrite', store => store.put(value)); }

/* Change one existing record in a single transaction. Does nothing if the record is gone,
   so a late write cannot bring back a deleted record or undo a change made meanwhile. */
async function updateStore(storeName, id, mutate) {
  return txStore(storeName, 'readwrite', store => {
    const req = store.get(id);
    req.onsuccess = () => {
      if (!req.result) return;
      mutate(req.result);
      store.put(req.result);
    };
  });
}

/* Delete one record by primary key from a named store. */
async function deleteStore(storeName, id) { return txStore(storeName, 'readwrite', store => store.delete(id)); }

/* Read every record from a named store. */
async function getAll(storeName) {
  return readStore(storeName, store => store.getAll(), result => result || []);
}
/* Retrieve one saved job, returning null when it no longer exists. */
async function getJob(id) {
  return readStore('jobs', store => store.get(id));
}

/* Read from IndexedDB with the same closed-connection recovery as writes. */
async function readStore(storeName, createRequest, normalize = value => value) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await initDb();
      const db = await dbPromise;
      return await new Promise((resolve, reject) => {
        try {
          const tx = db.transaction(storeName, 'readonly');
          const req = createRequest(tx.objectStore(storeName));
          req.onsuccess = () => resolve(normalize(req.result));
          req.onerror = () => reject(req.error);
        } catch (err) {
          reject(err);
        }
      });
    } catch (err) {
      if (attempt === 0 && (err.name === 'InvalidStateError' || /connection is closing/i.test(err.message || ''))) {
        dbConnection = null;
        dbPromise = null;
        continue;
      }
      throw err;
    }
  }
}
