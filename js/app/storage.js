function createIndexedDB() {
  const request = window.indexedDB.open('Scribbler', 1);

  request.onupgradeneeded = function(event) {
    const db = event.target.result;
    if (!db.objectStoreNames.contains('FileSystem')) {
      const objectStore = db.createObjectStore('FileSystem', { keyPath: 'id', autoIncrement: true });
      objectStore.createIndex('fileName', 'fileName', { unique: false });
    }
  };

  request.onsuccess = function(event) {
    console.log('Database opened successfully:', event.target.result);
  };

  request.onerror = function(event) {
    console.error('Error opening database:', event.target.error);
  };
}

createIndexedDB();

export function getAllFileNames() {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open('Scribbler', 1);
    request.onsuccess = function(event) {
      const db = event.target.result;
      const transaction = db.transaction(['FileSystem'], 'readonly');
      const objectStore = transaction.objectStore('FileSystem');
      const files = [];
      objectStore.openCursor().onsuccess = function(cursorEvent) {
        const cursor = cursorEvent.target.result;
        if (cursor) {
          files.push({ name: cursor.value.name, id: cursor.value.id, updateTime: cursor.value.updateTime });
          cursor.continue();
        } else {
          resolve(files);
        }
      };
      transaction.oncomplete = () => db.close();
    };
    request.onerror = event => reject(event.target.error);
  });
}

export function insertOrUpdateFile(nb, name, update_time, id) {
  const object = { nb, name, updateTime: update_time };
  if (typeof id !== 'undefined') object.id = id;
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open('Scribbler', 1);
    request.onsuccess = function(event) {
      const db = event.target.result;
      const transaction = db.transaction(['FileSystem'], 'readwrite');
      const objectStore = transaction.objectStore('FileSystem');
      const addObjectRequest = object.id ? objectStore.put(object) : objectStore.add(object);
      addObjectRequest.onsuccess = function(event) {
        resolve(object.id ? object.id : event.target.result);
      };
      transaction.oncomplete = () => db.close();
    };
    request.onerror = event => reject(event.target.error);
  });
}

export function deleteFileById(id) {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open('Scribbler', 1);
    request.onsuccess = function(event) {
      const db = event.target.result;
      const transaction = db.transaction(['FileSystem'], 'readwrite');
      const objectStore = transaction.objectStore('FileSystem');
      const deleteRequest = objectStore.delete(id);
      deleteRequest.onsuccess = () => resolve('Object deleted successfully');
      deleteRequest.onerror = event => reject(event.target.error);
      transaction.oncomplete = () => db.close();
    };
    request.onerror = event => reject(event.target.error);
  });
}

export function getFileById(id) {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open('Scribbler', 1);
    request.onsuccess = function(event) {
      const db = event.target.result;
      const transaction = db.transaction(['FileSystem'], 'readonly');
      const objectStore = transaction.objectStore('FileSystem');
      const getRequest = objectStore.get(parseInt(id));
      getRequest.onsuccess = function(event) {
        const result = event.target.result;
        if (result) resolve(result);
        else reject('Object not found');
      };
      getRequest.onerror = event => reject(event.target.error);
      transaction.oncomplete = () => db.close();
    };
    request.onerror = event => reject(event.target.error);
  });
}
