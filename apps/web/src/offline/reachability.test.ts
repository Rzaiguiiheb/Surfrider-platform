import { afterEach, describe, expect, it, vi } from 'vitest';
import { connectionProbePath, monitorReachability, type ReachabilityMonitor } from './reachability';

const monitors: ReachabilityMonitor[] = [];
afterEach(() => {
  for (const monitor of monitors.splice(0)) monitor.dispose();
  vi.useRealTimers();
});

function setup(fetcher: typeof fetch) {
  vi.useFakeTimers();
  const target = new EventTarget();
  const documentTarget = new EventTarget();
  const changed = vi.fn();
  let nativeOnline = true;
  let visible = true;
  const monitor = monitorReachability(changed, {
    eventTarget: target, visibilityTarget: documentTarget, browserOnline: () => nativeOnline,
    visible: () => visible, fetcher, intervalMs: 1000, timeoutMs: 500,
  });
  monitors.push(monitor);
  return { monitor, changed, target, documentTarget, setOnline(value: boolean) { nativeOnline = value; }, setVisible(value: boolean) { visible = value; } };
}

describe('app reachability', () => {
  it('checks internet access for local and LAN builds without adding an upstream dependency to hosted pages', () => {
    for (const host of ['localhost', '127.0.0.1', '[::1]', '192.168.1.4', '10.0.0.14', '172.24.1.6', 'surf-demo.local']) {
      expect(connectionProbePath(host)).toBe('/health/internet');
    }
    for (const host of ['surfquest.example.com', '172.32.1.6', '127.0.0.1.example.com', '203.0.113.8']) {
      expect(connectionProbePath(host)).toBe('/health/live');
    }
  });
  it('rechecks internet access even when localhost and the browser network flag stay available', async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn<typeof fetch>()
      .mockImplementationOnce(async () => Response.json({ status: 'ok' }))
      .mockImplementationOnce(async () => Response.json({ status: 'unreachable' }, { status: 503 }))
      .mockImplementationOnce(async () => Response.json({ status: 'ok' }));
    const monitor = monitorReachability(vi.fn(), {
      eventTarget: new EventTarget(), visibilityTarget: new EventTarget(), browserOnline: () => true,
      visible: () => true, fetcher, hostname: 'localhost', intervalMs: 1000,
    });
    monitors.push(monitor);
    await vi.advanceTimersByTimeAsync(0);
    expect(monitor.getState()).toBe('online');
    expect(fetcher).toHaveBeenCalledWith('/health/internet', expect.objectContaining({ cache: 'no-store' }));
    await vi.advanceTimersByTimeAsync(1000);
    expect(monitor.getState()).toBe('offline');
    await vi.advanceTimersByTimeAsync(1000);
    expect(monitor.getState()).toBe('online');
  });
  it('requires an uncached liveness response, detects outages without a browser event, and reconnects', async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockImplementationOnce(async () => Response.json({ status: 'ok' }))
      .mockRejectedValueOnce(new Error('network unreachable'))
      .mockImplementationOnce(async () => Response.json({ status: 'ok' }));
    const { monitor, changed } = setup(fetcher);
    expect(monitor.getState()).toBe('checking');
    await vi.advanceTimersByTimeAsync(0);
    expect(monitor.getState()).toBe('online');
    expect(fetcher).toHaveBeenCalledWith('/health/live', expect.objectContaining({ cache: 'no-store', redirect: 'error' }));
    await vi.advanceTimersByTimeAsync(1000);
    expect(monitor.getState()).toBe('offline');
    await vi.advanceTimersByTimeAsync(1000);
    expect(monitor.getState()).toBe('online');
    expect(changed.mock.calls).toEqual([['online', 'checking'], ['offline', 'online'], ['online', 'offline']]);
  });

  it('drops a late response after a browser offline event and probes before reporting Online', async () => {
    let finish!: (r: Response) => void;
    const fetcher = vi.fn<typeof fetch>().mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
      .mockImplementationOnce(async () => Response.json({ status: 'ok' }));
    const { monitor, target, setOnline } = setup(fetcher);
    const signal = fetcher.mock.calls[0]?.[1]?.signal;
    setOnline(false);
    target.dispatchEvent(new Event('offline'));
    expect(monitor.getState()).toBe('offline');
    expect(signal?.aborted).toBe(true);
    finish(Response.json({ status: 'ok' }));
    await vi.advanceTimersByTimeAsync(0);
    expect(monitor.getState()).toBe('offline');
    setOnline(true);
    target.dispatchEvent(new Event('online'));
    expect(monitor.getState()).toBe('offline');
    await vi.advanceTimersByTimeAsync(0);
    expect(monitor.getState()).toBe('online');
  });

  it('times out stalled requests and does not accept a generic HTML success page', async () => {
    const fetcher = vi.fn<typeof fetch>().mockImplementationOnce(() => new Promise(() => {}))
      .mockImplementationOnce(async () => new Response('<html>Captive portal</html>'))
      .mockImplementationOnce(async () => Response.json({ status: 'ok' }));
    const { monitor } = setup(fetcher);
    await vi.advanceTimersByTimeAsync(500);
    expect(monitor.getState()).toBe('offline');
    await vi.advanceTimersByTimeAsync(500);
    expect(monitor.getState()).toBe('offline');
    await vi.advanceTimersByTimeAsync(1000);
    expect(monitor.getState()).toBe('online');
  });

  it('pauses background polling, probes on visibility change, and cleans up on dispose', async () => {
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async () => Response.json({ status: 'ok' }));
    const { monitor, target, documentTarget, setVisible } = setup(fetcher);
    setVisible(false);
    await vi.advanceTimersByTimeAsync(2000);
    expect(fetcher).toHaveBeenCalledTimes(1);
    setVisible(true);
    documentTarget.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(0);
    expect(fetcher).toHaveBeenCalledTimes(2);
    monitor.dispose();
    target.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(2000);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
