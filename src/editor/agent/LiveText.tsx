import { type LiveTextProps, useLiveText } from "./useLiveText";

/** Append inert text nodes while streaming. Formatting runs once on the final message. */
export function LiveText(props: LiveTextProps) {
  const { ref } = useLiveText(props);

  return <span ref={ref} />;
}
