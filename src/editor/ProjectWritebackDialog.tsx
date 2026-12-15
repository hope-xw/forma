import type { FlowDifference } from "../domain/protected-flow";
import { useModalDialog } from "./useModalDialog";
import type { WritebackReview } from "../infrastructure/project-writeback";

export default function ProjectWritebackDialog({
  review,
  impact,
  apply,
  close,
}: {
  review: WritebackReview;
  impact?: FlowDifference[];
  apply: () => void;
  close: () => void;
}) {
  const ref = useModalDialog(true, close);
  const sections = [
    { title: "写入设计稿", items: review.changes },
    { title: "与当前设计冲突", items: review.conflicts },
    { title: "未映射的代码", items: review.warnings },
  ];
  return (
    <div className="modal-backdrop">
      <section
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label="React 工程回写"
        className="library-update-dialog review-wide"
      >
        <header className="review-sticky-header">
          <h2>React 工程回写</h2>
          <span>{review.changes.length} 项改动</span>
        </header>
        <div className="review-scroll-body">
          {!review.changes.length &&
            !review.conflicts.length &&
            !review.warnings.length && <p>当前设计与工程一致。</p>}
          {impact?.some(
            (d) => d.blocked || d.changedTarget || d.changedText,
          ) && (
            <section>
              <h3>应用后的保护流程</h3>
              <ul>
                {impact.map((d, i) =>
                  d.blocked || d.changedTarget || d.changedText ? (
                    <li key={i}>
                      第 {i + 1} 步 · 「{d.step.label}」 ·{" "}
                      {d.blocked ||
                        (d.changedTarget
                          ? d.step.targetName + " → " + d.actual?.targetName
                          : "文案变化，去向一致")}
                    </li>
                  ) : null,
                )}
              </ul>
            </section>
          )}
          {sections
            .filter((s) => s.items.length)
            .map(({ title, items }) => (
              <section key={title}>
                <h3>{title}</h3>
                <ul>
                  {items.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </section>
            ))}
          {review.conflicts.length > 0 && (
            <p>请核对上述字段，统一工程和原稿中的取值后重新选择 ZIP。</p>
          )}
        </div>
        <footer className="review-sticky-footer">
          <button onClick={close}>关闭</button>
          <button
            className="primary"
            disabled={!!review.conflicts.length || !review.changes.length}
            onClick={apply}
          >
            {review.warnings.length ? "仅应用已识别改动" : "应用到原设计稿"}
          </button>
        </footer>
      </section>
    </div>
  );
}
