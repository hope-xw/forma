export function saveStateCopy(saved: boolean, isDesktop = false) {
  const destination = isDesktop ? "已保存到本机" : "已保存到此浏览器";
  return {
    title: saved ? destination : "保存中",
    tip: saved ? destination : "正在保存…",
    desc: isDesktop
      ? "变更已自动保存在本机工作空间，随时可保存 .forma 设计文件"
      : "变更已自动保存在当前浏览器中，换设备前可下载 .forma 设计文件",
    shortStatus: saved ? "已保存" : "保存中",
  };
}

export function storageUnavailableCopy(isDesktop = false) {
  return isDesktop
    ? "本机工作空间暂时无法保存项目分组"
    : "当前浏览器暂时无法保存项目分组";
}

export const WELCOME_FRAME_PRESETS = {
  mobile: { label: "iPhone 16", w: 393, h: 852 },
  desktop: { label: "Desktop 1440×900", w: 1440, h: 900 },
} as const;
