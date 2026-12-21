import type { PluginCommand, PluginRecord } from "../application/plugins";
import { ArrowRight, CheckCircle2, LocateFixed, Upload, X } from "./icons";
import { onBackdrop, openPicker, takeFile } from "./react-events";
import type { PluginDialogProps } from "./usePlugins";
import "./plugins.css";

function Permission({ command }: { command: PluginCommand }) {
  const rule = command.rule;
  return (
    <div className="plugin-permission">
      <strong>{command.label}</strong>
      {rule.kind === "minSize" ? (
        <span>
          仅读取选中图层的宽高，检查是否小于 {rule.width} × {rule.height} px。
        </span>
      ) : (
        <span>
          读取选中图层的名称，提议添加前缀「<bdi>{rule.defaultPrefix}</bdi>
          」。每次改名都需确认。
        </span>
      )}
      <small>
        {command.id} · {command.requires.join(" · ")}
      </small>
    </div>
  );
}

function PackageInfo({ record }: { record: PluginRecord }) {
  const { manifest, builtin } = record;
  return (
    <div className="plugin-info">
      <strong>
        {manifest.name} <small>v{manifest.version}</small>
      </strong>
      <span>
        {builtin ? "Forma 内置" : "本机文件 · 自报作者 " + manifest.author}
      </span>
      <small>{manifest.id}</small>
    </div>
  );
}

function Manage(props: PluginDialogProps) {
  const { panel, records, warning, reset, manage, change } = props;
  if (panel.kind !== "manage") return null;
  if (warning)
    return (
      <>
        <p role="alert">{warning}</p>
        {panel.reset && (
          <button type="button" onClick={manage}>
            取消
          </button>
        )}
        <button type="button" className="danger" onClick={reset}>
          {panel.reset ? "确认重置" : "重置插件设置…"}
        </button>
      </>
    );
  return (
    <>
      {records.map((record) => {
        const removing = panel.remove === record;
        const { manifest, enabled, builtin } = record;
        return (
          <section
            className="plugin-package"
            key={manifest.id}
            data-plugin-id={manifest.id}
          >
            <div className="plugin-row">
              <PackageInfo record={record} />
              <div className="plugin-actions">
                {removing ? (
                  <>
                    <button type="button" onClick={manage}>
                      取消
                    </button>
                    <button
                      type="button"
                      className="danger"
                      onClick={() => change(record, null)}
                    >
                      确认卸载
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className="plugin-toggle"
                      onClick={() => change(record, !enabled)}
                    >
                      {enabled ? "停用" : "启用"}
                    </button>
                    {!builtin && (
                      <button
                        type="button"
                        onClick={() => change(record, null)}
                      >
                        卸载
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
            {removing && (
              <p role="status">
                将移除本机规则和授权，已确认的图层更改会保留。
              </p>
            )}
            <details>
              <summary>
                {enabled ? "已启用" : "已停用"} · {manifest.commands.length}{" "}
                条命令与权限
              </summary>
              {manifest.commands.map((cmd) => (
                <Permission command={cmd} key={cmd.id} />
              ))}
            </details>
          </section>
        );
      })}
    </>
  );
}

function Grant({ panel }: PluginDialogProps) {
  if (panel.kind !== "grant") return null;
  const { incoming, previous } = panel;
  const commands = incoming.manifest.commands;
  const old = previous?.manifest.commands ?? [];
  const renames = commands.filter((c) => c.rule.kind === "prefixName").length;
  return (
    <>
      <PackageInfo record={incoming} />
      <p>
        共 {commands.length} 条命令，
        {renames
          ? `其中 ${renames} 条可提议改名，每次都需确认。`
          : "全部仅读取选中图层的宽高。"}
      </p>
      {previous && (
        <div className="plugin-prior">
          <p>将替换以下版本，确认后重新授权并启用。</p>
          <PackageInfo record={previous} />
        </div>
      )}
      {commands.map((command) => {
        const before = old.find((item) => item.id === command.id);
        const changed =
          before && JSON.stringify(command) !== JSON.stringify(before);
        return (
          <div key={command.id} className="plugin-grant">
            {previous && (
              <small>{changed ? "变更前" : before ? "未变更" : "新增"}</small>
            )}
            {changed && (
              <>
                <Permission command={before} />
                <small>变更后</small>
              </>
            )}
            <Permission command={command} />
          </div>
        );
      })}
      {old
        .filter((c) => !commands.some((item) => item.id === c.id))
        .map((c) => (
          <div className="plugin-grant" key={c.id}>
            <small>将移除</small>
            <Permission command={c} />
          </div>
        ))}
      <p>命令只在手动运行时读取选区。规则不能联网、读写文件或调用 AI。</p>
    </>
  );
}

function Results({ panel, count, locate }: PluginDialogProps) {
  if (panel.kind !== "size") return null;
  const { issues, width, height } = panel;
  return (
    <>
      <p>
        {panel.source} · 只读检查 {count} 个图层，最小尺寸 {width} × {height} px
      </p>
      {issues.length ? (
        <>
          <strong>{issues.length} 个图层未达标</strong>
          <div className="plugin-results">
            {issues.map((item) => (
              <button
                type="button"
                key={item.id}
                aria-label={"定位 " + item.name}
                onClick={() => locate(item.id)}
              >
                <span>{item.name || "未命名图层"}</span>
                <span>
                  <b className={item.tooNarrow ? "plugin-short" : ""}>
                    {Math.floor(item.width * 100) / 100}
                  </b>
                  {" × "}
                  <b className={item.tooShort ? "plugin-short" : ""}>
                    {Math.floor(item.height * 100) / 100}
                  </b>{" "}
                  px
                </span>
                <LocateFixed size={14} aria-hidden="true" />
              </button>
            ))}
          </div>
        </>
      ) : (
        <div className="plugin-success">
          <CheckCircle2 size={16} />
          所选图层均符合尺寸要求
        </div>
      )}
      <p>仅比较布局宽高，不测量实际点击区域。</p>
    </>
  );
}

function Rename({ panel, count, field, editPrefix }: PluginDialogProps) {
  if (panel.kind !== "prefix") return null;
  const { changes } = panel;
  return (
    <>
      <p>
        {panel.source} · 读取 {count}{" "}
        个选中图层的名称，已有相同前缀的图层会跳过。
      </p>
      <label className="plugin-field">
        名称前缀
        <input
          ref={field}
          aria-label="名称前缀"
          value={panel.prefix}
          onChange={(ev) => editPrefix(ev.currentTarget.value)}
          autoComplete="off"
          spellCheck={false}
        />
      </label>
      {changes &&
        (changes.length ? (
          <>
            <strong>将修改 {changes.length} 个名称</strong>
            <div className="plugin-diff">
              {changes.map((item) => (
                <div key={item.id}>
                  <div>
                    <bdi>{item.before}</bdi>
                    <ArrowRight size={14} />
                    <bdi>{item.after}</bdi>
                  </div>
                  {item.paths.map((path, index) => (
                    <div className="plugin-path" key={index}>
                      <bdi>导出路径 · {path.before}</bdi>
                      <ArrowRight size={12} />
                      <bdi>{path.after}</bdi>
                    </div>
                  ))}
                </div>
              ))}
            </div>
            <p>改名可能影响导出文件和代码命名。确认后可一次撤销。</p>
          </>
        ) : (
          <p role="status">所有名称都已有此前缀，无需修改。</p>
        ))}
    </>
  );
}

export function PluginDialog(props: PluginDialogProps) {
  const { panel, close, file, read, dialogRef, warning, error, prefixError } =
    props;
  const title =
    panel.kind === "manage"
      ? "管理插件"
      : panel.kind === "install" || panel.kind === "grant"
        ? "安装本机插件"
        : panel.kind === "expired"
          ? "插件操作已取消"
          : panel.title;
  return (
    <div className="modal-backdrop" onPointerDown={onBackdrop(close)}>
      <div
        ref={dialogRef}
        className="file-browser plugin-dialog"
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="panel-heading">
          <strong>{title}</strong>
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            aria-label="关闭插件窗口"
            data-tip="关闭插件窗口"
            data-tip-kbd="Esc"
            onClick={close}
          >
            <X size={15} />
          </button>
        </div>
        <div
          className="plugin-body"
          key={panel.kind}
          ref={props.body}
          tabIndex={0}
        >
          {panel.kind === "manage" && <Manage {...props} />}
          {panel.kind === "install" && (
            <>
              <p>
                选择本机的 Forma
                规则文件，检查命令和权限后再授权。更新插件请使用同一标识的更高版本。
              </p>
              <p>
                支持 UTF-8 JSON 文件，最大 64 KiB。无法直接安装 Figma 或 Sketch
                的脚本插件。
              </p>
              <input
                hidden
                key={panel.attempt ?? 0}
                ref={file}
                aria-label="选择插件规则文件"
                type="file"
                accept=".json,application/json"
                onChange={takeFile(read)}
              />
            </>
          )}
          {panel.kind === "grant" && <Grant {...props} />}
          {panel.kind === "size" && <Results {...props} />}
          {panel.kind === "prefix" && <Rename {...props} />}
          {panel.kind === "expired" && <p role="alert">{panel.message}</p>}
        </div>
        {(error || prefixError) && (
          <p className="plugin-error" role="alert">
            {error || prefixError}
          </p>
        )}
        <footer>
          {panel.kind === "manage" && !warning && (
            <button type="button" onClick={props.install}>
              <Upload size={14} />
              安装插件…
            </button>
          )}
          <button type="button" onClick={close}>
            {panel.kind === "manage" || panel.kind === "size"
              ? "完成"
              : panel.kind === "expired"
                ? "关闭"
                : "取消"}
          </button>
          {panel.kind === "install" && (
            <button
              type="button"
              className="primary"
              disabled={panel.reading}
              onClick={openPicker(file)}
            >
              {panel.reading ? "正在读取…" : "选择规则文件…"}
            </button>
          )}
          {panel.kind === "grant" && (
            <button type="button" className="primary" onClick={props.authorize}>
              {panel.previous ? "授权并更新" : "授权并安装"}
            </button>
          )}
          {panel.kind === "prefix" &&
            (panel.changes ? (
              <button
                type="button"
                className="primary"
                key="confirm"
                disabled={!panel.changes.length}
                onClick={props.confirmRename}
              >
                确认改名
              </button>
            ) : (
              <button
                type="button"
                className="primary"
                key="preview"
                disabled={!!prefixError}
                onClick={props.preview}
              >
                预览更改
              </button>
            ))}
        </footer>
      </div>
    </div>
  );
}
