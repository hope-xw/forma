import type { DesktopPort } from "./desktop";
import { z } from "zod";

const text = z.string().min(1).max(1024);
export const reloadDeliverySchema = z.object({
  fileKey: text,
  documentId: text,
  sessionId: text,
  turnId: text,
  scopeId: text,
  planVersion: text,
  revision: z.number().int().nonnegative(),
  policy: text,
  lifetime: text,
  epoch: z.number().int(),
  library: z.string().max(256),
  skills: z.array(text).max(64),
  generationMode: z.enum(["auto", "html", "blueprint"]).optional(),
  routing: z.enum(["auto", "fast", "flagship"]).optional(),
});
export type ReloadDelivery = z.infer<typeof reloadDeliverySchema>;

export interface HostPort {
  desktop(): DesktopPort | undefined;
  isDesktopRuntime(): boolean;
  usesAppleShortcuts(): boolean;
  canSampleColor(): boolean;
  sampleScreenColor(): Promise<string | undefined>;
  hasDatabase(): boolean;
  currentUrl(): URL;
  navigate(url: string, replace?: boolean): void;
  setRoute(url: string, tabId: string | null, replace: boolean): void;
  openWindow(url: string): void;
  copyText(text: string): Promise<boolean>;
  writeClipboard(text: string): Promise<void>;
  readClipboard(): Promise<string>;
  executeEdit(action: string): void;
  readImageUrl(file: File): Promise<string>;
  readText(file: Blob): Promise<string>;
  readBytes(file: Blob): Promise<Uint8Array>;
  openImageConfigModal(): void;
  onOpenImageConfig(action: () => void): () => void;
}
export const recentLimit = 24;
export interface PreferencesPort {
  get(key: string): string | null;
  put(key: string, value: string): void;
  forget(key: string): void;
  savedTheme(): "light" | "dark";
  readPersistedTabs(): string | null;
  recentOpens(): string[];
  rememberOpen(key: string): void;
  returningFromEditor(): string | undefined;
  readMinimapPreference(): boolean | undefined;
  setMinimapPreference(expanded: boolean): void;
  subscribeMinimap(listener: () => void): () => void;
  readPreference(key: string): string | null;
  writePreference(key: string, value: string): void;
  readReloadDelivery(): ReloadDelivery | null;
  consumeReloadDelivery(): void;
  armReloadDelivery(snapshot: () => ReloadDelivery | null): () => void;
}
