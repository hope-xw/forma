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
  maskImageApiKey,
  validateImageEndpoint,
} from "../src/agent/image-providers";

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
});
export type ResolvedImageProviderProfile = z.infer<typeof profile>;
export type MaskedImageProviderProfile = Omit<
  ResolvedImageProviderProfile,
  "apiKey"
> & { maskedKey: string };
function masked({
  apiKey,
  ...p
}: ResolvedImageProviderProfile): MaskedImageProviderProfile {
  return { ...p, maskedKey: maskImageApiKey(apiKey) };
}
export class ImageConfigStore {
  private readonly dir: string;
  private readonly filename: string;
  constructor({
    configDir = process.env.FORMA_AGENT_CONFIG_DIR ??
      path.join(homedir(), ".forma"),
  }: { configDir?: string } = {}) {
    this.dir = configDir;
    this.filename = path.join(configDir, "image-providers.json");
  }
  private read(): ResolvedImageProviderProfile[] {
    try {
      return file.parse(JSON.parse(readFileSync(this.filename, "utf8")))
        .profiles;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw Error("图像服务配置文件无效或不可读");
    }
  }
  private save(profiles: ResolvedImageProviderProfile[]) {
    mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    chmodSync(this.dir, 0o700);
    const tmp = this.filename + "." + randomUUID() + ".tmp";
    try {
      writeFileSync(tmp, JSON.stringify({ version: 1, profiles }), {
        flag: "wx",
        mode: 0o600,
      });
      renameSync(tmp, this.filename);
    } finally {
      rmSync(tmp, { force: true });
    }
  }
  getStatus() {
    const profiles = this.read().map(masked);
    const activeProfile = profiles[0] ?? null;
    return {
      configured: !!activeProfile,
      activeProfileId: activeProfile?.id ?? null,
      activeProfile,
      profiles,
    };
  }
  getResolvedProfile(id?: string) {
    const profiles = this.read();
    return (
      (id === undefined ? profiles[0] : profiles.find((p) => p.id === id)) ??
      null
    );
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
    this.save([p, ...this.read()]);
    return masked(p);
  }
  updateProfile(id: string, patch: unknown) {
    const data = fields.omit({ providerId: true }).partial().parse(patch);
    const profiles = this.read();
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
    const profiles = this.read();
    const index = profiles.findIndex((p) => p.id === id);
    if (index < 0) throw Error("找不到图像服务配置");
    const [target] = profiles.splice(index, 1);
    this.save([target, ...profiles]);
    return masked(target);
  }
  deleteProfile(id: string) {
    const profiles = this.read();
    const next = profiles.filter((p) => p.id !== id);
    if (next.length === profiles.length) throw Error("找不到图像服务配置");
    this.save(next);
  }
}
