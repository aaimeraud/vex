// Keeps one Realtime channel open through failures, without knowing
// Supabase: `open` creates a channel and returns how to close it.
//
// Phases: connecting -> joined; a failure -> waiting -> connecting again.
// Each connection gets a generation number: anything an older one reports,
// or an open that finishes after being replaced, is ignored and closed. So
// there is never more than one live channel.

export type ChannelStatus = "SUBSCRIBED" | "CHANNEL_ERROR" | "TIMED_OUT" | "CLOSED";

export type KeepSubscribedOptions = {
  /** Opens a channel that reports its status; resolves to its close. */
  open: (report: (status: ChannelStatus) => void) => Promise<() => void>;
  /** Events may have been missed: reload the data. */
  onResync: () => void;
};

const FIRST_RETRY_MS = 1_000;
const MAX_RETRY_MS = 30_000;

/** Wait before the next reconnection: 1 s, 2 s, 4 s… up to 30 s. */
export function retryDelay(attempt: number): number {
  return Math.min(FIRST_RETRY_MS * 2 ** attempt, MAX_RETRY_MS);
}

type Phase = "connecting" | "joined" | "waiting" | "stopped";

export function keepSubscribed({ open, onResync }: KeepSubscribedOptions) {
  let phase: Phase = "connecting";
  let generation = 0;
  let attempt = 0;
  let joinedOnce = false;
  let close: (() => void) | null = null;
  let retry: ReturnType<typeof setTimeout> | null = null;

  function connect() {
    phase = "connecting";
    generation += 1;
    const mine = generation;
    open((status) => {
      if (mine === generation) report(status);
    })
      .then((closeChannel) => {
        // Replaced or stopped while opening: this channel is not wanted.
        if (mine !== generation) closeChannel();
        else close = closeChannel;
      })
      .catch((error: unknown) => {
        if (mine !== generation) return;
        console.error("realtime channel could not open", error);
        retryLater();
      });
  }

  function report(status: ChannelStatus) {
    if (status === "SUBSCRIBED") {
      phase = "joined";
      attempt = 0;
      // A rejoin: events may have been missed while disconnected.
      if (joinedOnce) onResync();
      joinedOnce = true;
    } else {
      console.error("realtime channel dropped", status);
      retryLater();
    }
  }

  // Closes the current channel and invalidates its generation.
  function drop() {
    generation += 1;
    close?.();
    close = null;
  }

  function retryLater() {
    drop();
    phase = "waiting";
    retry = setTimeout(() => {
      retry = null;
      connect();
    }, retryDelay(attempt));
    attempt += 1;
  }

  connect();

  return {
    /** Back online or in the foreground: catch up, rejoining if needed. */
    wake() {
      if (phase === "joined") {
        onResync();
      } else if (phase === "waiting") {
        // Don't wait for the backoff: the joining channel will resync.
        if (retry !== null) clearTimeout(retry);
        retry = null;
        attempt = 0;
        connect();
      }
      // connecting: the join under way will do; stopped: nothing.
    },
    stop() {
      phase = "stopped";
      if (retry !== null) clearTimeout(retry);
      retry = null;
      drop();
    },
  };
}
