import { cornerCurves, type CornerCurve } from "../domain/smooth-corners";

export const cornerChoices: Record<
  CornerCurve,
  { label: string; path: string; hint: string }
> = {
  circular: {
    label: "常规",
    path: "M2 16V13A11 11 0 0 1 13 2H16",
    hint: "用四分之一圆弧连接直边，适合普通按钮和胶囊",
  },
  continuous: {
    label: "iOS 连续",
    path: "M2 16C2 11.8 2 10 2.6 8.1C3.3 5.5 5.5 3.3 8.1 2.6C10 2 11.8 2 16 2",
    hint: "从直边逐渐弯曲，适合 iOS 与 iPadOS 的图标、卡片和程序坞",
  },
  squircle: {
    label: "超椭圆",
    path: "M2 16C2 9.86 2 6.45 4.23 4.23C6.45 2 9.86 2 16 2",
    hint: "采用四次超椭圆，大半径下仍保留较方正的轮廓",
  },
  custom: {
    label: "自定义",
    path: "M2 15C2 6 6 2 15 2M1 15H3M15 1V3M2 8V2H8",
    hint: "用平滑度微调直边和圆弧的过渡，保留导入稿的平滑算法",
  },
};

export function CornerCurvePicker({
  value,
  disabled,
  empty,
  onChange,
}: {
  value?: CornerCurve;
  disabled: boolean;
  empty: boolean;
  onChange: (curve: CornerCurve) => void;
}) {
  return (
    <div role="group" aria-label="圆角类型" className="corner-curves">
      <div className="corner-caption">
        圆角类型
        {!value ? (
          <span>混合</span>
        ) : empty ? (
          <span>设置半径后可见</span>
        ) : null}
      </div>
      <div className="layout-options">
        {cornerCurves.map((key, index) => {
          const { label, hint, path } = cornerChoices[key];
          const name = key === "squircle" ? "超椭圆角" : label + "圆角";
          return (
            <button
              type="button"
              key={key}
              aria-label={name}
              aria-pressed={key === value}
              disabled={disabled}
              data-tip={name}
              data-tip-desc={hint}
              data-tip-side="left"
              onClick={() => key !== value && onChange(key)}
              onKeyDown={(event) => {
                if (event.key !== "ArrowLeft" && event.key !== "ArrowRight")
                  return;
                event.preventDefault();
                event.stopPropagation();
                const count = cornerCurves.length;
                const next =
                  (index + (event.key === "ArrowRight" ? 1 : count - 1)) %
                  count;
                event.currentTarget.parentElement
                  ?.querySelectorAll("button")
                  [next].focus();
                if (value !== cornerCurves[next]) onChange(cornerCurves[next]);
              }}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 18 18"
                aria-hidden="true"
              >
                <path
                  d={path}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
