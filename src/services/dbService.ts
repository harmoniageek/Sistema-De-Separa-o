import { openDB, IDBPDatabase } from 'idb';
import { OSData } from './geminiService';

const DB_NAME = 'solo_separator_db';
const STORE_NAME = 'os_history';
const CATALOG_STORE = 'product_catalog';

export async function initDB() {
  return openDB(DB_NAME, 2, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
      if (oldVersion < 2) {
        db.createObjectStore(CATALOG_STORE, { keyPath: 'codigo' });
      }
    },
  });
}

export async function saveProductPhoto(codigo: string, foto: string) {
  const db = await initDB();
  await db.put(CATALOG_STORE, { codigo, foto });
}

export async function getProductPhoto(codigo: string): Promise<string | undefined> {
  const db = await initDB();
  const entry = await db.get(CATALOG_STORE, codigo);
  return entry?.foto;
}

export async function saveOS(os: OSData) {
  const db = await initDB();
  await db.put(STORE_NAME, os);
}

export async function getAllOS(): Promise<OSData[]> {
  const db = await initDB();
  return db.getAll(STORE_NAME);
}

export async function getOSById(id: string): Promise<OSData | undefined> {
  const db = await initDB();
  return db.get(STORE_NAME, id);
}

export async function deleteOS(id: string) {
  const db = await initDB();
  await db.delete(STORE_NAME, id);
}
