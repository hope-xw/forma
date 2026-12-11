/** Preserve model prose as inert text. Only common emphasis and inline code
 * receive styling; links and HTML never become executable markup. */
export function AssistantReply({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*\n]{1,1000}\*\*|`[^`\n]{1,1000}`)/g);
  return (
    <>
      {parts.map((s, i) =>
        s.startsWith("**") && s.endsWith("**") && s.length > 4 ? (
          <strong key={i}>{s.slice(2, -2)}</strong>
        ) : s.startsWith("`") && s.endsWith("`") && s.length > 2 ? (
          <code key={i}>{s.slice(1, -1)}</code>
        ) : (
          s
        ),
      )}
    </>
  );
}
