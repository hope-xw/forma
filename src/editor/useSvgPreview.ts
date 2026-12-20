import { useEffect, useState } from "react";
import { useEditorPort } from "./useEditorPort";

export function useSvgPreview(svg?: string | null) {
  const { createSvgPreview } = useEditorPort("assets");
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!svg) {
      setUrl(null);
      return;
    }
    const preview = createSvgPreview(svg);
    setUrl(preview.url);
    return () => preview.release();
  }, [svg, createSvgPreview]);
  return url;
}
