'use client';

import type { AREventName } from '@ar-shared/schemas';

export function track(event: AREventName, props: Record<string, unknown>) {
  if (typeof window === 'undefined') return;
  // posthog-js initialised in providers.tsx; capture via global instance
  import('posthog-js').then(({ default: posthog }) => {
    posthog.capture(event, {
      ...props,
      $set_once: { first_venue: props['venue'] },
    });
  });
}
