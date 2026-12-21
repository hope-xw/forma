import type {
  AgentStatusResponse,
  DetectedManagedCliPublic,
  DetectProviderResponse,
  ImageProvidersStatusResponse,
  MaskedProviderProfile,
  ModelCapabilityOverrides,
  ProviderPresetPublic,
  SaveImageProviderPayload,
  SearchProviderId,
  SearchProvidersStatusResponse,
} from "../application/ports/agent";
import { useEditorPort } from "./useEditorPort";
import { useEffect, useRef, useState } from "react";
import { inferModelCapabilities } from "../application/model-capabilities";
import { useModalDialog } from "./useModalDialog";
import { FALLBACK_PROVIDERS, guessProviderFromKey } from "./agent/presentation";

export interface ModelConfigModalProps {
  open: boolean;
  onClose(): void;
  status: AgentStatusResponse | null;
  onStatusChange(status: AgentStatusResponse): void;
  initialTab?: "connect" | "profiles" | "images" | "search";
}

type RunAction = (action: (signal: AbortSignal) => Promise<void>) => void;

export type ConnectProviderProps = {
  providers: ProviderPresetPublic[];
  selectedId: string;
  select(id: string): void;
  busy: boolean;
  run: RunAction;
  saved(status: AgentStatusResponse): void;
};
export function useConnectProvider({
  providers,
  selectedId,
  select,
  busy,
  run,
  saved,
}: ConnectProviderProps) {
  const { detectProvider, saveProviderProfile } = useEditorPort("agent");

  const [key, setKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [baseUrl, setBaseUrl] = useState("");
  const [label, setLabel] = useState("");
  const [preferred, setPreferred] = useState("");
  const [result, setResult] = useState<DetectProviderResponse | null>(null);
  const [model, setModel] = useState("");
  const [manual, setManual] = useState(false);
  const [overrides, setOverrides] = useState<ModelCapabilityOverrides>({});
  const resultRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    resultRef.current?.scrollIntoView({ block: "nearest" });
  }, [result]);
  const provider = providers.find((p) => p.id === selectedId);
  const guess = guessProviderFromKey(key);
  const conflict =
    selectedId &&
    selectedId !== "custom" &&
    guess.providerId !== selectedId &&
    providers.find((p) => p.id === guess.providerId);
  const custom = selectedId === "custom";
  const valid =
    provider &&
    (!provider.requiresKey || !!key.trim()) &&
    (!custom || !!baseUrl.trim());
  const caps =
    result && model.trim()
      ? (result.models.find((m) => m.id === model.trim())?.capabilities ??
        (result.selectedModel === model.trim()
          ? result.capabilities
          : inferModelCapabilities(selectedId, result.protocol, model.trim())))
      : null;

  function choose(id: string, carryKey = false) {
    if (id === selectedId) return;
    select(id);
    if (!carryKey) setKey("");
    setShowKey(false);
    setBaseUrl("");
    setLabel("");
    setPreferred("");
    setResult(null);
    setOverrides({});
  }
  function changeModel(value: string) {
    setModel(value);
    setOverrides({});
  }
  function detect() {
    if (!valid) return;
    run(async (signal) => {
      setResult(null);
      const next = await detectProvider(
        {
          providerId: selectedId,
          apiKey: key.trim() || undefined,
          baseUrl: baseUrl.trim() || undefined,
          preferredModel: preferred.trim() || undefined,
        },
        signal,
      );
      if (signal.aborted) return;
      changeModel(next.selectedModel);
      setManual(false);
      setResult(next);
    });
  }
  function save() {
    if (!result || !model.trim()) return;
    run(async (signal) => {
      const { status } = await saveProviderProfile(
        {
          providerId: selectedId,
          apiKey: key.trim() || undefined,
          baseUrl: result.baseUrl,
          selectedModel: model.trim(),
          label: label.trim() || undefined,
          capabilityOverrides: Object.keys(overrides).length
            ? overrides
            : undefined,
        },
        signal,
      );
      if (!signal.aborted) saved(status);
    });
  }
  return {
    state: {
      providers,
      selectedId,
      busy,
      key,
      showKey,
      baseUrl,
      label,
      preferred,
      result,
      model,
      manual,
      overrides,
      provider,
      conflict,
      custom,
      valid,
      caps,
    },
    actions: {
      editAddress(value: string) {
        setBaseUrl(value);
        setResult(null);
      },
      editKey(value: string) {
        setKey(value);
        setResult(null);
      },
      editPreference(value: string) {
        setPreferred(value);
        setResult(null);
      },
      changeManualModel(checked: boolean) {
        setManual(checked);
        if (!checked && result) changeModel(result.selectedModel);
      },

      setKey,
      setShowKey,
      setBaseUrl,
      setLabel,
      setPreferred,
      setResult,
      setManual,
      setOverrides,
      choose,
      changeModel,
      detect,
      save,
    },
    refs: { resultRef },
  };
}

export type ProfileCardProps = {
  profile: MaskedProviderProfile;
  active: boolean;
  busy: boolean;
  run: RunAction;
  updated(status: AgentStatusResponse, note?: string): void;
};
export function useProfileCard({
  profile,
  active,
  busy,
  run,
  updated,
}: ProfileCardProps) {
  const {
    updateProviderProfile,
    refreshProviderProfile,
    deleteProviderProfile,
  } = useEditorPort("agent");

  const { id, providerId, selectedModel, capabilities } = profile;
  const editable = profile.source === "saved";
  const serverOverrides =
    profile.activeModelOverrides ??
    profile.modelOverrides?.[selectedModel] ??
    {};
  const [optimisticOverrides, setOptimisticOverrides] =
    useState<ModelCapabilityOverrides | null>(null);
  useEffect(() => {
    setOptimisticOverrides(null);
  }, [profile.updatedAt, selectedModel]);
  const overrides = optimisticOverrides ?? serverOverrides;
  function patch(
    changes: Parameters<typeof updateProviderProfile>[1],
    nextOptimistic?: ModelCapabilityOverrides | null,
  ) {
    if (nextOptimistic !== undefined) setOptimisticOverrides(nextOptimistic);
    run(async (signal) => {
      try {
        const res = await updateProviderProfile(id, changes, signal);
        if (!signal.aborted) {
          setOptimisticOverrides(null);
          updated(res.status);
        }
      } catch (err) {
        if (!signal.aborted) setOptimisticOverrides(null);
        throw err;
      }
    });
  }
  const refreshProfile = () =>
    run(async (signal) => {
      const res = await refreshProviderProfile(id, signal);
      if (!signal.aborted)
        updated(res.status, res.probeNote || "模型列表已刷新");
    });
  const removeProfile = () =>
    run(async (signal) => {
      const res = await deleteProviderProfile(id, signal);
      if (!signal.aborted) updated(res.status, "已删除连接");
    });
  return {
    profile,
    active,
    busy,
    providerId,
    selectedModel,
    capabilities,
    editable,
    overrides,
    patch,
    refreshProfile,
    removeProfile,
  };
}

export type SearchConfigTabProps = { busy: boolean; run: RunAction };
export function useSearchConfigTab({ busy, run }: SearchConfigTabProps) {
  const {
    fetchSearchProviders,
    fetchManagedCliStatus,
    updateSearchProviders,
    deleteSearchProvider,
  } = useEditorPort("agent");

  const [status, setStatus] = useState<SearchProvidersStatusResponse | null>(
    null,
  );
  const [clis, setClis] = useState<DetectedManagedCliPublic[] | null>(null);
  const [id, setId] = useState<SearchProviderId>("tavily");
  const [key, setKey] = useState("");
  const [loadError, setLoadError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void fetchSearchProviders(signal)
      .then((next) => {
        if (signal.aborted) return;
        setStatus(next);
        setId(next.activeProvider ?? "tavily");
      })
      .catch((err: Error) => {
        if (!signal.aborted) setLoadError(err.message);
      });
    void fetchManagedCliStatus(signal)
      .then((next) => {
        if (!signal.aborted) setClis(next.clis);
      })
      .catch((err: Error) => {
        if (!signal.aborted) setLoadError(err.message);
      });
    return () => controller.abort();
  }, []);
  const current = status?.providers[id];
  const change = (patch: Parameters<typeof updateSearchProviders>[0]) =>
    run(async (signal) => {
      const next = await updateSearchProviders(patch, signal);
      if (!signal.aborted) {
        setStatus(next);
        setKey("");
      }
    });
  const clearSearchProvider = () =>
    run(async (signal) => {
      const next = await deleteSearchProvider(id, signal);
      if (!signal.aborted) {
        setStatus(next);
        setKey("");
      }
    });
  const refreshManagedClients = () =>
    run(async (signal) => {
      const next = await fetchManagedCliStatus(signal);
      if (!signal.aborted) setClis(next.clis);
    });
  return {
    selectPreset(value: string) {
      const selected = status?.presets.find((item) => item.id === value);
      if (selected) {
        setId(selected.id);
        setKey("");
      }
    },

    busy,
    status,
    clis,
    id,
    setId,
    key,
    setKey,
    loadError,
    current,
    change,
    clearSearchProvider,
    refreshManagedClients,
  };
}

export function useModelDialog({
  status,
  onClose,
  onStatusChange,
  initialTab,
}: Omit<ModelConfigModalProps, "open">) {
  const {
    syncConfiguredAgentHint,
    fetchProviders,
    fetchAgentStatus,
    fetchImageProviders,
    syncConfiguredImageHint,
    updateImageReuseSetting,
    saveImageProvider,
    activateImageProvider,
    testImageProvider,
    deleteImageProvider,
  } = useEditorPort("agent");

  const dialog = useModalDialog(true, onClose);
  const [tab, setTab] = useState<"connect" | "profiles" | "images" | "search">(
    initialTab ?? "connect",
  );
  const [providers, setProviders] = useState(FALLBACK_PROVIDERS);
  const [selectedId, setSelectedId] = useState(
    status?.activeProfile?.providerId ?? "",
  );
  const [imgStatus, setImgStatus] =
    useState<ImageProvidersStatusResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const pending = useRef<AbortController | null>(null);
  const initialRead = useRef<AbortController | null>(null);
  const notify = useRef(onStatusChange);
  notify.current = (next) => {
    syncConfiguredAgentHint(Boolean(next.configured && next.activeProfile));
    onStatusChange(next);
  };

  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void fetchProviders(signal)
      .then((list) => {
        if (!signal.aborted) setProviders(list);
      })
      .catch(() => {});
    const statusRequest = new AbortController();
    initialRead.current = statusRequest;
    void fetchAgentStatus(statusRequest.signal)
      .then((next) => {
        if (statusRequest.signal.aborted) return;
        notify.current(next);
        setSelectedId(
          (current) => current || next.activeProfile?.providerId || "",
        );
      })
      .catch((err) => {
        if (!statusRequest.signal.aborted) setError(err.message);
      });
    return () => {
      controller.abort();
      statusRequest.abort();
      pending.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (tab !== "images") return;
    setImgStatus(null);
    const controller = new AbortController();
    void fetchImageProviders(controller.signal)
      .then((next) => {
        if (controller.signal.aborted) return;
        setImgStatus(next);
        syncConfiguredImageHint(next.configured);
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error ? err.message : "读取生图配置失败，请重试",
          );
        }
      });
    return () => {
      controller.abort();
    };
  }, [tab]);

  const run: RunAction = async (action) => {
    if (pending.current) return;
    initialRead.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action(controller.signal);
    } catch (err) {
      if (!controller.signal.aborted)
        setError(err instanceof Error ? err.message : "请求失败，请重试");
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  };
  const profiles = status?.profiles ?? [];
  const applyImageStatus = (
    next: ImageProvidersStatusResponse,
    statusNotice: string,
  ) => {
    setImgStatus(next);
    syncConfiguredImageHint(next.configured);
    setNotice(statusNotice);
  };
  const refreshConfiguration = () =>
    run(async (signal) => {
      const next = await fetchAgentStatus(signal);
      if (!signal.aborted) notify.current(next);
    });
  const changeReuse = (enabled: boolean) =>
    run(async (signal) => {
      const next = await updateImageReuseSetting(enabled, signal);
      if (!signal.aborted) applyImageStatus(next, "已更新密钥复用设置");
    });
  const saveImageProfile = (input: SaveImageProviderPayload) =>
    run(async (signal) => {
      const next = await saveImageProvider(input, signal);
      if (!signal.aborted) {
        applyImageStatus(next, "生图服务配置已保存");
      }
    });
  const activateImageProfile = (profileId: string) =>
    run(async (signal) => {
      const next = await activateImageProvider(profileId, signal);
      if (!signal.aborted) {
        applyImageStatus(next, "已切换当前生图服务");
      }
    });
  const testImageProfile = (profileId: string) =>
    run(async (signal) => {
      const res = await testImageProvider(profileId, signal);
      if (!signal.aborted) {
        if (!res.ok) {
          setError(res.note || "生图连接测试未通过");
        } else {
          setNotice(res.note || "生图服务连接测试通过");
        }
      }
    });
  const removeImageProfile = (profileId: string) =>
    run(async (signal) => {
      const next = await deleteImageProvider(profileId, signal);
      if (!signal.aborted) {
        applyImageStatus(next, "已删除生图连接");
      }
    });
  const refreshImageProfiles = () =>
    run(async (signal) => {
      const next = await fetchImageProviders(signal);
      if (!signal.aborted) {
        applyImageStatus(next, "生图连接列表已刷新");
      }
    });
  return {
    showTab(t: typeof tab) {
      setTab(t);
      setError("");
      setNotice("");
    },
    chooseProvider(id: typeof selectedId) {
      setSelectedId(id);
      setError("");
    },
    savedProvider(next: Parameters<typeof notify.current>[0]) {
      notify.current(next);
      onClose();
    },
    updatedProvider(next: Parameters<typeof notify.current>[0], note?: string) {
      notify.current(next);
      setNotice(note ?? "");
    },

    status,
    onClose,
    dialog,
    tab,
    setTab,
    providers,
    selectedId,
    setSelectedId,
    imgStatus,
    busy,
    error,
    setError,
    notice,
    setNotice,
    notify,
    run,
    profiles,
    refreshConfiguration,
    changeReuse,
    saveImageProfile,
    activateImageProfile,
    testImageProfile,
    removeImageProfile,
    refreshImageProfiles,
  };
}
