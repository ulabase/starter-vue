<script setup lang="ts">
import { RouterView } from 'vue-router';
import ConsentsGate from './ConsentsGate.vue';
import SessionStatus from './SessionStatus.vue';
</script>

<template>
  <!-- Above the router on purpose: a blocked user cannot pass authGuard, because
       the session check is one of the requests the rule refuses. -->
  <ConsentsGate>
    <SessionStatus />
    <RouterView />
  </ConsentsGate>
</template>
