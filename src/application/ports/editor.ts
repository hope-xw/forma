import type { PersistedAgentSession } from "../../contracts/agent-session";
import type { AgentPort } from "./agent";
import type { AssetPort } from "./assets";
import type { BridgePort } from "./bridge";
import type { DeliveryPort } from "./delivery";
import type { FilePort } from "./files";
import type { HostPort, PreferencesPort } from "./host";
import type { LibraryPort } from "./libraries";
import type { MemoryPort } from "./memory";
import type { SandboxPort } from "./sandbox";

export interface SessionPort {
  createEmptyAgentSession(input: {
    fileKey: string;
    documentId: string;
    revision: number;
    title?: string;
  }): PersistedAgentSession;
  listFileAgentSessions(fileKey: string): Promise<PersistedAgentSession[]>;
  saveAgentSession(
    session: PersistedAgentSession,
  ): Promise<PersistedAgentSession>;
  deleteAgentSession(sessionId: string): Promise<void>;
}

/** Provided once per React root. Individual controllers request only the ports they use. */
export interface EditorPorts {
  readonly files: FilePort;
  readonly assets: AssetPort;
  readonly delivery: DeliveryPort;
  readonly libraries: LibraryPort;
  readonly memory: MemoryPort;
  readonly host: HostPort;
  readonly preferences: PreferencesPort;
  readonly agent: AgentPort;
  readonly sessions: SessionPort;
  readonly bridge: BridgePort;
  readonly sandbox: () => Promise<SandboxPort>;
}
