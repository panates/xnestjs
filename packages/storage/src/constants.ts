/**
 * Injection token of the resolved `StorageOptions`, after env variables are applied.
 */
export const STORAGE_OPTIONS = Symbol('STORAGE_OPTIONS');
/**
 * Injection token of a random UUID that identifies one registered storage module.
 * The module does not export it, so only providers inside the storage module can
 * inject it.
 */
export const STORAGE_MODULE_ID = Symbol('STORAGE_MODULE_ID');
