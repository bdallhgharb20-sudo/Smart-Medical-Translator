import test from 'node:test';
import assert from 'node:assert/strict';
import { appPinService, validatePinFormat } from './AppPinService';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem(k: string) {
      return store.has(k) ? store.get(k)! : null;
    },
    setItem(k: string, v: string) {
      store.set(k, String(v));
    },
    removeItem(k: string) {
      store.delete(k);
    },
    clear() {
      store.clear();
    }
  };
}

test('validatePinFormat enforces 4-16 non-whitespace characters', () => {
  assert.equal(validatePinFormat('123').valid, false);
  assert.equal(validatePinFormat('12 34').valid, false);
  assert.equal(validatePinFormat('12345678901234567').valid, false);
  assert.equal(validatePinFormat(' 2026 ').valid, true);
  assert.equal(validatePinFormat('Med2026').cleaned, 'Med2026');
});

test('appPinService full lifecycle: default disabled -> set -> lock -> verify -> disable', async () => {
  (globalThis as any).localStorage = createMemoryStorage();
  appPinService.resetSessionForTesting();

  assert.equal(appPinService.isPinEnabled(), false);
  assert.equal(appPinService.shouldShowLockScreen(), false);

  const badSet = await appPinService.setPin('12');
  assert.equal(badSet.success, false);

  const okSet = await appPinService.setPin('2468');
  assert.equal(okSet.success, true);
  assert.equal(appPinService.isPinEnabled(), true);
  assert.equal(appPinService.shouldShowLockScreen(), false);

  appPinService.lockNow();
  assert.equal(appPinService.shouldShowLockScreen(), true);

  const wrong = await appPinService.verifyPin('9999');
  assert.equal(wrong.valid, false);
  assert.equal(appPinService.shouldShowLockScreen(), true);

  const right = await appPinService.verifyPin('2468');
  assert.equal(right.valid, true);
  assert.equal(appPinService.shouldShowLockScreen(), false);

  const wrongDisable = await appPinService.disablePin('0000');
  assert.equal(wrongDisable.success, false);
  assert.equal(appPinService.isPinEnabled(), true);

  const okDisable = await appPinService.disablePin('2468');
  assert.equal(okDisable.success, true);
  assert.equal(appPinService.isPinEnabled(), false);
  assert.equal(appPinService.shouldShowLockScreen(), false);
});
