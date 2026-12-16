import { describe, expect, it } from 'vitest';
import { tokenStore } from './token-store';

describe('tokenStore', () => {
  it('keeps the token in memory and sessionStorage, and clears both', () => {
    expect(tokenStore.get()).toBeNull();
    tokenStore.set('jwt');
    expect(tokenStore.get()).toBe('jwt');
    expect(sessionStorage.getItem('supplychainiq.token')).toBe('jwt');
    tokenStore.clear();
    expect(tokenStore.get()).toBeNull();
    expect(sessionStorage.getItem('supplychainiq.token')).toBeNull();
  });

  it('restores the token from sessionStorage after a reload', () => {
    sessionStorage.setItem('supplychainiq.token', 'saved');
    expect(tokenStore.get()).toBe('saved');
  });
});
