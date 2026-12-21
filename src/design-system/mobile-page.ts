import type { DesignDocument } from "../domain/document";
import type { Point } from "../domain/geometry";
import { assembleKitTemplate } from "./kit-builder";
import { mobileLibrary } from "./mobile";
import { bindMobileVariant } from "./mobile-appearance";
import { MobileDrawing } from "./mobile-layout";
export type { MobileLayout } from "./mobile-layout";

export class MobilePage extends MobileDrawing {
  assemble(doc: DesignDocument, position: Point) {
    bindMobileVariant(this.nodes, this.appearance);
    const used = new Set(this.placements.map((p) => p.component));
    return assembleKitTemplate(
      doc,
      used.size
        ? {
            ...mobileLibrary,
            components: mobileLibrary.components.filter((c) => used.has(c.id)),
          }
        : mobileLibrary,
      this,
      position,
      this.placements,
    );
  }
}
