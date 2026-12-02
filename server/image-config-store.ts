import {
  chmodSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { randomUUID } from "node:crypto";
import { homedir } from "node:os";
import path from "node:path";
import { z } from "zod";
import {
  IMAGE_PROVIDER_PRESETS,
  imageProviderIdSchema,
  findReusableImageProviderForChat,
  maskImageApiKey,
  validateImageEndpoint,
} from "../src/agent/image-providers";

import { AgentConfigStore } from "./agent-config-store";
import { getProviderPreset } from "../src/agent/provider-registry";

const fields = z.strictObject({
  providerId: imageProviderIdSchema,
  name: z.string().trim().min(1).max(120),
  label: z.string().trim().max(120).optional(),
  cutoutUrl: z.string().trim().max(2048).optional(),
  updatedAt: z.string().max(64).optional(),
  baseUrl: z.string().trim().min(1).max(2048),
  model: z.string().trim().min(1).max(256),
  apiKey: z.string().trim().max(4096),
});
const create = fields.partial().required({ providerId: true });
const profile = fields
  .extend({ id: z.string().uuid() })
  .superRefine((p, ctx) => {
    try {
      for (const raw of [p.baseUrl, p.cutoutUrl]) {
        if (raw === undefined) continue;
        const url = validateImageEndpoint(raw, p.providerId);
        if (url.search || url.hash) throw Error();
      }
    } catch {
      ctx.addIssue({ code: "custom", message: "图像服务地址无效" });
    }
    if (IMAGE_PROVIDER_PRESETS[p.providerId].requiresKey && !p.apiKey)
      ctx.addIssue({ code: "custom", message: "请配置图像服务密钥" });
  });
const file = z.strictObject({
  version: z.literal(1),
  profiles: z.array(profile),
  autoReuseChatKey: z.boolean().optional(),
});
export type ResolvedImageProviderProfile = z.infer<typeof profile>;
export type MaskedImageProviderProfile = Omit<
  ResolvedImageProviderProfile,
  "apiKey"
> & { maskedKey: string };
export interface ReusableChatProfile {
  providerId: string;
  apiKey: string;
  baseUrl?: string;
  enabled?: boolean;
}
type EffectiveProfile = ResolvedImageProviderProfile & {
  reusedFromChatProvider?: string;
};

function reusedProfile(chat: ReusableChatProfile): EffectiveProfile | null {
  const providerId = findReusableImageProviderForChat(chat.providerId);
  if (!providerId || chat.enabled === false || !chat.apiKey.trim()) return null;
  const preset = IMAGE_PROVIDER_PRESETS[providerId];
  let baseUrl = preset.baseUrl;
  if (chat.baseUrl) {
    // Keep regional keys on their issuing origin. Never send a proxy's key to the vendor.
    const canonical = preset.reusableChatProviderIds?.[0];
    const trusted = canonical
      ? (getProviderPreset(canonical)?.baseUrls ?? [])
      : [];
    try {
      const origin = validateImageEndpoint(chat.baseUrl, providerId).origin;
      if (
        ![preset.baseUrl, ...trusted].some(
          (url) => new URL(url).origin === origin,
        )
      )
        return null;
      baseUrl = origin + new URL(preset.baseUrl).pathname;
    } catch {
      return null;
    }
  }
  return {
    id: "chat-" + providerId,
    providerId,
    name: preset.name,
    model: preset.models[0],
    baseUrl,
    apiKey: chat.apiKey.trim(),
    reusedFromChatProvider: chat.providerId,
  };
}

function masked({
  apiKey,
  ...p
}: ResolvedImageProviderProfile): MaskedImageProviderProfile {
  return { ...p, maskedKey: maskImageApiKey(apiKey) };
}
export class ImageConfigStore {
  private readonly dir: string;
  private readonly filename: string;
  private readonly defaultReuse: boolean;
  constructor({
    autoReuseChatKey = true,
    configDir = process.env.FORMA_AGENT_CONFIG_DIR ??
      path.join(homedir(), ".forma"),
  }: { configDir?: string; autoReuseChatKey?: boolean } = {}) {
    this.defaultReuse = autoReuseChatKey;
    this.dir = configDir;
    this.filename = path.join(configDir, "image-providers.json");
  }
  private read(): z.infer<typeof file> {
    try {
      return file.parse(JSON.parse(readFileSync(this.filename, "utf8")));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT")
        return { version: 1, profiles: [] };
      throw Error("图像服务配置文件无效或不可读");
    }
  }
  private save(
    profiles: ResolvedImageProviderProfile[],
    autoReuseChatKey = this.read().autoReuseChatKey ?? this.defaultReuse,
  ) {
    mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    chmodSync(this.dir, 0o700);
    const tmp = this.filename + "." + randomUUID() + ".tmp";
    try {
      writeFileSync(
        tmp,
        JSON.stringify({ version: 1, profiles, autoReuseChatKey }),
        {
          flag: "wx",
          mode: 0o600,
        },
      );
      renameSync(tmp, this.filename);
    } finally {
      rmSync(tmp, { force: true });
    }
  }
  private reusable(chatProfiles?: ReusableChatProfile[]) {
    if (!chatProfiles) {
      const chat = new AgentConfigStore({ configDir: this.dir });
      const { profiles, activeProfileId } = chat.getStatus();
      const ids = new Set([activeProfileId, ...profiles.map((p) => p.id)]);
      chatProfiles = [...ids].flatMap((id) => {
        const p = id && chat.getResolvedProfile(id);
        return p ? [p] : [];
      });
    }
    return chatProfiles.map(reusedProfile).filter((p) => p !== null);
  }
  setAutoReuseChatKey(enabled: boolean) {
    this.save(this.read().profiles, z.boolean().parse(enabled));
  }
  getStatus(chatProfiles?: ReusableChatProfile[]) {
    const state = this.read();
    const profiles = state.profiles.map(masked);
    const autoReuseChatKey = state.autoReuseChatKey ?? this.defaultReuse;
    const reusable = autoReuseChatKey ? this.reusable(chatProfiles) : [];
    const activeProfile =
      profiles[0] ?? (reusable[0] ? masked(reusable[0]) : null);
    return {
      configured: !!activeProfile,
      activeProfileId: activeProfile?.id ?? null,
      activeProfile,
      profiles,
      autoReuseChatKey,
      reusableChatImageProviders: [
        ...new Set(reusable.map((p) => p.providerId)),
      ],
    };
  }
  resolveEffectiveProfile(
    options: {
      profileId?: string;
      preferVector?: boolean;
      chatProfiles?: ReusableChatProfile[];
    } = {},
  ): EffectiveProfile | null {
    const state = this.read();
    const matches = (p: EffectiveProfile) =>
      (options.profileId === undefined || options.profileId === p.id) &&
      (options.preferVector === undefined ||
        Boolean(IMAGE_PROVIDER_PRESETS[p.providerId].supportsVector) ===
          options.preferVector);
    const explicit = state.profiles.find(matches);
    if (explicit) return explicit;
    if (
      !(state.autoReuseChatKey ?? this.defaultReuse) ||
      options.preferVector ||
      (options.profileId && !options.profileId.startsWith("chat-"))
    )
      return null;
    return this.reusable(options.chatProfiles).find(matches) ?? null;
  }
  getResolvedProfile(id?: string) {
    return this.resolveEffectiveProfile({ profileId: id });
  }
  createProfile(input: unknown) {
    const data = create.parse(input);
    const preset = IMAGE_PROVIDER_PRESETS[data.providerId];
    const p = profile.parse({
      id: randomUUID(),
      baseUrl: preset.baseUrl,
      model: preset.models[0],
      apiKey: "",
      ...data,
      name: data.name ?? (data.label || preset.name),
      updatedAt: data.updatedAt ?? new Date().toISOString(),
    });
    this.save([p, ...this.read().profiles]);
    return masked(p);
  }
  updateProfile(id: string, patch: unknown) {
    const data = fields.omit({ providerId: true }).partial().parse(patch);
    const profiles = this.read().profiles;
    const i = profiles.findIndex((p) => p.id === id);
    if (i < 0) throw Error("找不到图像服务配置");
    const p = profile.parse({
      ...profiles[i],
      ...data,
      updatedAt: new Date().toISOString(),
    });
    profiles[i] = p;
    this.save(profiles);
    return masked(p);
  }
  activateProfile(id: string): MaskedImageProviderProfile {
    const profiles = this.read().profiles;
    const index = profiles.findIndex((p) => p.id === id);
    if (index < 0) throw Error("找不到图像服务配置");
    const [target] = profiles.splice(index, 1);
    this.save([target, ...profiles]);
    return masked(target);
  }
  deleteProfile(id: string) {
    const profiles = this.read().profiles;
    const next = profiles.filter((p) => p.id !== id);
    if (next.length === profiles.length) throw Error("找不到图像服务配置");
    this.save(next);
  }
}
