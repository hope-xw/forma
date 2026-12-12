// Discovery runs third-party executables too, so it uses the same boundary as a turn.
export function cliEnvironment(source: NodeJS.ProcessEnv) {
  return Object.fromEntries(
    Object.entries(source).filter(
      ([key]) =>
        /^(?:PATH|HOME|USER|LOGNAME|SHELL|TERM|LANG|TMPDIR|HTTP_PROXY|HTTPS_PROXY|NO_PROXY|NODE_EXTRA_CA_CERTS|SSL_CERT_FILE)$/.test(
          key,
        ) ||
        /^(?:LC|XDG|ANTHROPIC|OPENAI|CODEX|OPENCODE|DEEPSEEK|GEMINI|GOOGLE)_/.test(
          key,
        ),
    ),
  );
}
