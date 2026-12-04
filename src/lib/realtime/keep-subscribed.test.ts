import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { keepSubscribed, retryDelay, type ChannelStatus } from "./keep-subscribed";

// A fake channel: the test decides when it joins or fails.
function fakeChannels() {
  const opened: { report: (status: ChannelStatus) => void; closed: boolean }[] = [];
  const pending: (() => void)[] = [];
  let holdOpen = false;
  const open = vi.fn(async (report: (status: ChannelStatus) => void) => {
    const channel = { report, closed: false };
    opened.push(channel);
    if (holdOpen) await new Promise<void>((resolve) => pending.push(resolve));
    return () => {
      channel.closed = true;
    };
  });
  return {
    open,
    opened,
    /** The next opens wait until `release()`, like a slow setAuth(). */
    hold: () => (holdOpen = true),
    release: () => {
      holdOpen = false;
      for (const resolve of pending.splice(0)) resolve();
    },
  };
}

const flush = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("keepSubscribed", () => {
  it("opens one channel and resyncs only when it rejoins", async () => {
    const channels = fakeChannels();
    const onResync = vi.fn();
    keepSubscribed({ open: channels.open, onResync });
    await flush();

    channels.opened[0]?.report("SUBSCRIBED");
    expect(channels.open).toHaveBeenCalledTimes(1);
    expect(onResync).not.toHaveBeenCalled();
  });

  it("closes a failed channel and retries after 1 s, then 2 s", async () => {
    const channels = fakeChannels();
    const onResync = vi.fn();
    keepSubscribed({ open: channels.open, onResync });
    await flush();

    channels.opened[0]?.report("CHANNEL_ERROR");
    expect(channels.opened[0]?.closed).toBe(true);
    await vi.advanceTimersByTimeAsync(999);
    expect(channels.open).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(channels.open).toHaveBeenCalledTimes(2);

    channels.opened[1]?.report("TIMED_OUT");
    await vi.advanceTimersByTimeAsync(2_000);
    expect(channels.open).toHaveBeenCalledTimes(3);
  });

  it("resyncs once when a channel joins again after a failure", async () => {
    const channels = fakeChannels();
    const onResync = vi.fn();
    keepSubscribed({ open: channels.open, onResync });
    await flush();
    channels.opened[0]?.report("SUBSCRIBED");
    channels.opened[0]?.report("CLOSED");
    await vi.advanceTimersByTimeAsync(1_000);

    channels.opened[1]?.report("SUBSCRIBED");
    expect(onResync).toHaveBeenCalledTimes(1);
  });

  it("ignores what an old channel reports", async () => {
    const channels = fakeChannels();
    const onResync = vi.fn();
    keepSubscribed({ open: channels.open, onResync });
    await flush();
    channels.opened[0]?.report("SUBSCRIBED");
    channels.opened[0]?.report("CHANNEL_ERROR");
    await vi.advanceTimersByTimeAsync(1_000);

    channels.opened[0]?.report("CHANNEL_ERROR");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(channels.open).toHaveBeenCalledTimes(2);
  });

  it("does not open a second channel when woken while the first is still opening", async () => {
    const channels = fakeChannels();
    channels.hold();
    const onResync = vi.fn();
    const subscription = keepSubscribed({ open: channels.open, onResync });

    subscription.wake();
    channels.release();
    await vi.advanceTimersByTimeAsync(60_000);

    expect(channels.open).toHaveBeenCalledTimes(1);
    expect(channels.opened[0]?.closed).toBe(false);
  });

  it("resyncs once when woken while joined", async () => {
    const channels = fakeChannels();
    const onResync = vi.fn();
    const subscription = keepSubscribed({ open: channels.open, onResync });
    await flush();
    channels.opened[0]?.report("SUBSCRIBED");

    subscription.wake();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(onResync).toHaveBeenCalledTimes(1);
    expect(channels.open).toHaveBeenCalledTimes(1);
  });

  it("reconnects at once when woken while waiting to retry, and resyncs once", async () => {
    const channels = fakeChannels();
    const onResync = vi.fn();
    const subscription = keepSubscribed({ open: channels.open, onResync });
    await flush();
    channels.opened[0]?.report("SUBSCRIBED");
    channels.opened[0]?.report("CHANNEL_ERROR");

    subscription.wake();
    await flush();
    expect(channels.open).toHaveBeenCalledTimes(2);
    channels.opened[1]?.report("SUBSCRIBED");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(onResync).toHaveBeenCalledTimes(1);
    expect(channels.open).toHaveBeenCalledTimes(2);
  });

  it("closes the channel on stop, even one that finishes opening afterwards", async () => {
    const channels = fakeChannels();
    channels.hold();
    const subscription = keepSubscribed({ open: channels.open, onResync: vi.fn() });

    subscription.stop();
    channels.release();
    await flush();
    expect(channels.opened[0]?.closed).toBe(true);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(channels.open).toHaveBeenCalledTimes(1);
  });

  it("retries when opening throws", async () => {
    const onResync = vi.fn();
    const open = vi.fn().mockRejectedValueOnce(new Error("setAuth failed"));
    const channels = fakeChannels();
    open.mockImplementation(channels.open);
    vi.spyOn(console, "error").mockImplementation(() => {});
    keepSubscribed({ open, onResync });

    await vi.advanceTimersByTimeAsync(1_000);
    expect(open).toHaveBeenCalledTimes(2);
  });
});

describe("retryDelay", () => {
  it("doubles from one second and stops at thirty", () => {
    expect([0, 1, 2, 3, 4, 5, 6].map(retryDelay)).toEqual([
      1_000, 2_000, 4_000, 8_000, 16_000, 30_000, 30_000,
    ]);
  });
});
