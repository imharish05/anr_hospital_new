// Lightweight pub-sub bus for tracking global API activity and blocking loader overlays
// without creating circular dependencies between services and React components.

let requestCount = 0;
let blockingCount = 0;
let blockingMessage = 'Loading...';
let showBar = false;
let barDelayTimer = null;

const listeners = new Set();

const notify = () => {
  const snapshot = getSnapshot();
  listeners.forEach((fn) => fn(snapshot));
};

export const getSnapshot = () => ({
  requestCount,
  blockingCount,
  blockingMessage,
  isBarVisible: showBar || blockingCount > 0,
  isBlocking: blockingCount > 0,
});

export const loaderBus = {
  subscribe(listener) {
    listeners.add(listener);
    listener(getSnapshot());
    return () => listeners.delete(listener);
  },

  startRequest() {
    requestCount += 1;
    if (!showBar && !barDelayTimer) {
      // Avoid flashing the progress bar on sub-120ms responses
      barDelayTimer = setTimeout(() => {
        barDelayTimer = null;
        if (requestCount > 0) {
          showBar = true;
          notify();
        }
      }, 120);
    } else {
      notify();
    }
  },

  endRequest() {
    requestCount = Math.max(0, requestCount - 1);
    if (requestCount === 0) {
      if (barDelayTimer) {
        clearTimeout(barDelayTimer);
        barDelayTimer = null;
      }
      if (showBar) {
        showBar = false;
      }
    }
    notify();
  },

  showBlocking(message = 'Loading...') {
    blockingCount += 1;
    if (message) blockingMessage = message;
    notify();
  },

  hideBlocking() {
    blockingCount = Math.max(0, blockingCount - 1);
    if (blockingCount === 0) {
      blockingMessage = 'Loading...';
    }
    notify();
  },
};
