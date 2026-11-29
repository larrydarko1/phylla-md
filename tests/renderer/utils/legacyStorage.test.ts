import { describe, it, expect, beforeEach } from 'vitest';

import { migrateLegacyStorageKeys } from '@/renderer/utils/legacyStorage';

describe('migrateLegacyStorageKeys', () => {
    beforeEach(() => {
        localStorage.clear();
    });

    it('renames leaf-* keys to phylla-*', () => {
        localStorage.setItem('leaf-last-selected-file', '/vault/old.md');
        localStorage.setItem('leaf-tabs-/vault', '{"tabs":[]}');
        migrateLegacyStorageKeys(localStorage);
        expect(localStorage.getItem('phylla-last-selected-file')).toBe('/vault/old.md');
        expect(localStorage.getItem('phylla-tabs-/vault')).toBe('{"tabs":[]}');
        expect(localStorage.getItem('leaf-last-selected-file')).toBeNull();
        expect(localStorage.getItem('leaf-tabs-/vault')).toBeNull();
    });

    it('keeps an existing phylla-* value and drops the legacy one', () => {
        localStorage.setItem('leaf-last-selected-file', '/vault/old.md');
        localStorage.setItem('phylla-last-selected-file', '/vault/new.md');
        migrateLegacyStorageKeys(localStorage);
        expect(localStorage.getItem('phylla-last-selected-file')).toBe('/vault/new.md');
        expect(localStorage.getItem('leaf-last-selected-file')).toBeNull();
    });

    it('leaves unrelated keys alone', () => {
        localStorage.setItem('other', 'x');
        migrateLegacyStorageKeys(localStorage);
        expect(localStorage.getItem('other')).toBe('x');
    });
});
