export function parseFontFamilies(css) {
  // Consume strings and escapes intact. A comment separates CSS identifier
  // tokens and, without a closing marker, consumes the rest of the input.
  if (css.includes("/*"))
    css = css.replace(
      /\\[\s\S]|"(?:[^"\\]|\\[\s\S])*"?|'(?:[^'\\]|\\[\s\S])*'?|\/\*[\s\S]*?(?:\*\/|$)/gu,
      (token) => (token.startsWith("/*") ? " " : token),
    );
  const families = [];
  let start = 0,
    name = "",
    quote = "",
    quoted = false,
    space = false;
  function finish(end) {
    if (name)
      families.push({
        name,
        quoted,
        css: css.slice(start, end).replace(/^[ \t\n\r\f]+/, ""),
      });
    start = end + 1;
    name = "";
    quote = "";
    quoted = space = false;
  }
  // Consume a complete escape before interpreting commas, quotes or whitespace.
  for (const match of css.matchAll(
    /\\(?:[\da-fA-F]{1,6}(?:\r\n|[ \t\r\n\f])?|\r\n|[\s\S]|$)|[ \t\r\n\f]+|[^\\"', \t\r\n\f]+|["',]/gu,
  )) {
    const token = match[0];
    if (!quote && token === ",") {
      finish(match.index);
    } else if (token === quote) {
      quote = "";
    } else if (!quote && (token === "'" || token === '"')) {
      quote = token;
      quoted = true;
    } else if (!quote && /^[ \t\r\n\f]/.test(token)) {
      space = !!name;
    } else {
      let value = token;
      if (token[0] === "\\") {
        const escaped = token.slice(1);
        if (/^[\r\n\f]/.test(escaped)) continue;
        if (/^[\da-fA-F]/.test(escaped)) {
          const cp = parseInt(escaped, 16);
          value =
            cp && cp <= 0x10ffff && !(cp >= 0xd800 && cp <= 0xdfff)
              ? String.fromCodePoint(cp)
              : "\ufffd";
        } else value = escaped || "\ufffd";
      }
      name += (space ? " " : "") + value;
      space = false;
    }
  }
  finish(css.length);
  return families;
}
