type NativeTarget =
  Window | Document | HTMLElement | SVGElement | MediaQueryList | AbortSignal;
type EventsFor<T extends NativeTarget> = T extends Window
  ? WindowEventMap
  : T extends Document
    ? DocumentEventMap
    : T extends MediaQueryList
      ? MediaQueryListEventMap
      : T extends AbortSignal
        ? AbortSignalEventMap
        : T extends SVGElement
          ? SVGElementEventMap
          : HTMLElementEventMap;

export type Unsubscribe = () => void;
type Subscribe<Result> = <
  T extends NativeTarget,
  K extends keyof EventsFor<T> & string,
>(
  target: T | null | undefined,
  type: K,
  handler: (event: EventsFor<T>[K]) => void,
  options?: boolean | AddEventListenerOptions,
) => Result;

// Store the exact host, callback and capture flag used at registration. A ref,
// media query or options object can change before an effect is disposed.
export const listen: Subscribe<Unsubscribe> = (
  target,
  type,
  handler,
  options,
) => {
  if (!target) return () => {};
  const capture =
    typeof options === "boolean" ? options : (options?.capture ?? false);
  // Independent roots may register the same handler. Each owns its own registration.
  const listener: EventListener = (event) =>
    handler(event as Parameters<typeof handler>[0]);
  target.addEventListener(type, listener, options);
  let active = true;
  return () => {
    if (!active) return;
    active = false;
    target.removeEventListener(type, listener, { capture });
  };
};

// A group belongs to one mounted surface or one gesture. Roll back partial
// setup if a host rejects a later subscription.
export function listenAll(install: (on: Subscribe<void>) => void): Unsubscribe {
  const subscriptions: Unsubscribe[] = [];
  const dispose = () => {
    for (const stop of subscriptions.splice(0).reverse()) stop();
  };
  try {
    install((target, type, handler, options) => {
      subscriptions.push(listen(target, type, handler, options));
    });
  } catch (error) {
    dispose();
    throw error;
  }
  return dispose;
}

export function observePointer(
  host: Window,
  pointerId: number,
  move: (event: PointerEvent) => void,
) {
  const end = (event: PointerEvent) => {
    if (event.pointerId === pointerId) stop();
  };
  const stop = listenAll((on) => {
    on(host, "pointermove", (event) => {
      if (event.pointerId === pointerId) move(event);
    });
    on(host, "pointerup", end);
    on(host, "pointercancel", end);
    on(host, "blur", () => stop());
  });
  return stop;
}
