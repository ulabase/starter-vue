import { mount } from '@vue/test-utils';
import { computed, ref } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiError, RetryWait } from '@ulabase/kit-vue';
import SessionStatus from './SessionStatus.vue';

// The component only reads the session state: the kit's composable is replaced by this store.
const retrying = ref<RetryWait | null>(null);
const unavailable = ref<ApiError | null>(null);
const initializing = ref(false);
const authenticated = ref(false);
vi.mock('@ulabase/kit-vue', () => ({
  useAuth: () => ({ retrying, unavailable, initializing, isAuthenticated: computed(() => authenticated.value) }),
}));

beforeEach(() => {
  vi.useFakeTimers();
  retrying.value = null;
  unavailable.value = null;
  initializing.value = false;
  authenticated.value = false;
});
afterEach(() => vi.useRealTimers());

describe('SessionStatus', () => {
  it('counts down while the service is busy, with the attempt', async () => {
    retrying.value = { status: 429, attempt: 1, attempts: 4, seconds: 5, until: Date.now() + 5000 };
    const w = mount(SessionStatus);
    expect(w.text()).toContain('The service is busy. Trying again in 5 s.');
    expect(w.text()).toContain('Attempt 2 of 4.');

    await vi.advanceTimersByTimeAsync(2000);
    expect(w.text()).toContain('Trying again in 3 s.');
  });

  it('says the service is not answering, with try again, when the check gave up', () => {
    unavailable.value = { status: 503, message: 'down' };
    const w = mount(SessionStatus);
    expect(w.text()).toContain('The service is not answering right now.');
    expect(w.find('button').text()).toBe('Try again');
  });

  it('shows nothing about the service to a user already signed in', () => {
    unavailable.value = { status: 503, message: 'down' };
    authenticated.value = true;
    expect(mount(SessionStatus).text()).toBe('');
  });

  it('shows Loading only after 300 ms of session check', async () => {
    initializing.value = true;
    const w = mount(SessionStatus);
    expect(w.text()).not.toContain('Loading…');
    await vi.advanceTimersByTimeAsync(300);
    expect(w.text()).toContain('Loading…');
  });

  it('shows nothing when the session is restored', async () => {
    const w = mount(SessionStatus);
    await vi.advanceTimersByTimeAsync(1000);
    expect(w.text()).toBe('');
  });
});
