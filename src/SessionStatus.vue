<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue';
import { useAuth } from '@ulabase/kit-vue';

/*
 * What the page shows while the session is being restored, above the router view, since the
 * guard is what waits (issue 23): a countdown when the service is busy and the kit waits before
 * trying again, a quiet "Loading…" when the check takes more than 300 ms, and "try again" when the
 * service did not answer at all. The user stays signed in through all of it.
 */
const auth = useAuth();

const now = ref(Date.now());
let ticker: ReturnType<typeof setInterval> | undefined;
watch(
  () => auth.retrying.value,
  wait => {
    clearInterval(ticker);
    if (wait) {
      now.value = Date.now();
      ticker = setInterval(() => (now.value = Date.now()), 1000);
    }
  },
  { immediate: true },
);
const secondsLeft = computed(() => {
  const wait = auth.retrying.value;
  return wait ? Math.max(0, Math.ceil((wait.until - now.value) / 1000)) : 0;
});

// "Loading…" only after 300 ms, so a fast check shows nothing
const slow = ref(false);
let delay: ReturnType<typeof setTimeout> | undefined;
watch(
  () => auth.initializing.value && !auth.retrying.value,
  loading => {
    clearTimeout(delay);
    slow.value = false;
    if (loading) delay = setTimeout(() => (slow.value = true), 300);
  },
  { immediate: true },
);

const unavailable = computed(() => !auth.isAuthenticated.value && !auth.retrying.value && auth.unavailable.value !== null);

function tryAgain(): void {
  window.location.reload();
}

onUnmounted(() => {
  clearInterval(ticker);
  clearTimeout(delay);
});
</script>

<template>
  <div v-if="auth.retrying.value" class="session-status" role="status" aria-live="polite">
    <p class="session-status-title">The service is busy. Trying again in {{ secondsLeft }} s.</p>
    <p class="session-status-detail">Attempt {{ auth.retrying.value.attempt + 1 }} of {{ auth.retrying.value.attempts }}.</p>
  </div>
  <div v-else-if="unavailable" class="session-status" role="alert">
    <p class="session-status-title">The service is not answering right now.</p>
    <button type="button" class="btn-primary" @click="tryAgain">Try again</button>
  </div>
  <div v-else-if="slow" class="session-status" role="status" aria-live="polite">
    <p class="session-status-detail">Loading…</p>
  </div>
</template>

<style scoped>
/* In the page area, where the route would be: the router view is empty while the guard waits. */
.session-status {
  display: grid;
  justify-items: center;
  gap: var(--space-3);
  max-width: 32rem;
  margin: var(--space-8) auto;
  padding: var(--space-4);
  text-align: center;
}

.session-status-title {
  margin: 0;
  font-size: var(--text-lg);
  color: var(--color-text);
}

.session-status-detail {
  margin: 0;
  font-size: var(--text-base);
  color: var(--color-text-muted);
}
</style>
