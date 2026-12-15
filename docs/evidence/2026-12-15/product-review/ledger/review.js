window.formaReview = {
  "date": "2026-12-15",
  "baseDate": "2026-12-14",
  "archive": "../../../2026-12-14/ui-audit/",
  "scope": "本次调整 5 条。其余 599 条沿用 12 月 14 日结论，未做全量复测。",
  "historical": {
    "通过": 551,
    "未满足": 43,
    "待验": 10
  },
  "reviewed": {
    "通过": 546,
    "未满足": 44,
    "待验": 10,
    "待补证": 3,
    "需要澄清": 1
  },
  "changes": {
    "08.17-R02": {
      "status": "未满足",
      "title": "仅允许本轮联网，停止后下一轮仍然开启",
      "reason": "开启一次后，连续两轮请求都带有联网许可。刷新和另建文件后开关也曾显示开启。聊天请求全部在浏览器内截停，未观察到对外检索。",
      "regression": "全局允许后仅授权一轮。分别在成功、停止和失败后发下一轮，再刷新、换会话和换文件。未经再次授权，开关与请求都应关闭。",
      "evidence": "../scope/scope.json"
    },
    "08.01-R05": {
      "status": "需要澄清",
      "title": "智能路由和遵循配置有不同含义",
      "reason": "原文把切回自动写成沿用已存设置。智能路由显式发送 auto，遵循配置不传覆盖值。受控请求记录能区分两者，不能证明最终选择了哪个模型。",
      "regression": "先明确两个选项各自的行为。保存非自动偏好，分别选智能路由和遵循配置，逐次核对请求、实际路由与选中模型。",
      "evidence": "../scope/scope.json"
    },
    "01.04-R04": {
      "status": "待补证",
      "title": "组合输入期间的真实快捷键尚未验证",
      "reason": "脚本注入 rft 组合串与最终文字，组合结束后才按 Enter。未复现系统候选窗中的逐键输入和选词。",
      "regression": "在改名框、原位文字中用系统中文输入法逐键输入 R、F、T，分别按 Enter 确认和 Esc 取消，核对文本、图层数、工具状态与一次撤销结果。",
      "evidence": "../../../../../scripts/check-follow-files.mjs#L627-L652"
    },
    "05.02-R05": {
      "status": "待补证",
      "title": "已验证绑定传播，缺少从界面建立绑定的证据",
      "reason": "样稿预先带有五类绑定。模式切换、重开、预览与导出验证了已有引用，未覆盖用户逐个创建绑定。",
      "regression": "从未绑定图层开始，在界面分别绑定文字、可见性、行距、单边内边距和单角。修改变量后逐项核对画布、重开、预览和独立工程。",
      "evidence": "../../../../../scripts/check-follow-systems.mjs#L715-L759"
    },
    "08.06-R02": {
      "status": "待补证",
      "title": "可点击整理，还需核对整理结果",
      "reason": "轮数和画布保留已有记录。脚本点击整理后等待 550 毫秒就切换会话，未检查摘要生成、保存和后续使用。",
      "regression": "构造达到整理条件的多轮对话，等到完成并核对摘要。切换会话、重开后继续提问，检查保留的约束、文件、轮次和画布。失败时应保留原对话。",
      "evidence": "../../../../../scripts/check-follow-wave.mjs#L155-L164"
    }
  },
  "tasks": {
    "01.09-R07": {
      "id": "UI-16",
      "priority": "P0",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-16"
    },
    "01.10-R03": {
      "id": "UI-03",
      "priority": "P0",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-03"
    },
    "01.10-R11": {
      "id": "UI-03",
      "priority": "P0",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-03"
    },
    "01.02-R05": {
      "id": "UI-01",
      "priority": "P0",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-01"
    },
    "08.17-R02": {
      "id": "RV-01",
      "priority": "P0",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#RV-01"
    },
    "01.07-R08": {
      "id": "UI-15",
      "priority": "P1",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-15"
    },
    "02.14-R05": {
      "id": "UI-22",
      "priority": "P1",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-22"
    },
    "02.08-R03": {
      "id": "UI-20",
      "priority": "P1",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-20"
    },
    "04.21-R04": {
      "id": "UI-27",
      "priority": "P1",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-27"
    },
    "04.02-R03": {
      "id": "UI-24",
      "priority": "P1",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-24"
    },
    "04.14-R05": {
      "id": "UI-25",
      "priority": "P1",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-25"
    },
    "03.03-R05": {
      "id": "UI-02",
      "priority": "P1",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-02"
    },
    "05.03-R07": {
      "id": "UI-11",
      "priority": "P1",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-11"
    },
    "05.03-R08": {
      "id": "UI-11",
      "priority": "P1",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-11"
    },
    "04.22-R04": {
      "id": "UI-07",
      "priority": "P1",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-07"
    },
    "08.22-R03": {
      "id": "UI-35",
      "priority": "P1",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-35"
    },
    "06.05-R05": {
      "id": "UI-13",
      "priority": "P1",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-13"
    },
    "07.03-R06": {
      "id": "UI-30",
      "priority": "P1",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-30"
    },
    "05.01-R06": {
      "id": "UI-29",
      "priority": "P1",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-29"
    },
    "05.02-R05": {
      "id": "RV-04",
      "priority": "P1",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#RV-04"
    },
    "08.10-R04": {
      "id": "UI-33",
      "priority": "P1",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-33"
    },
    "08.04-R04": {
      "id": "UI-31",
      "priority": "P1",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-31"
    },
    "08.12-R02": {
      "id": "UI-34",
      "priority": "P1",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-34"
    },
    "08.23-R04": {
      "id": "UI-36",
      "priority": "P1",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-36"
    },
    "06.04-R03": {
      "id": "UI-05",
      "priority": "P1",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-05"
    },
    "06.04-R08": {
      "id": "UI-05",
      "priority": "P1",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-05"
    },
    "06.04-R05": {
      "id": "UI-06",
      "priority": "P1",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-06"
    },
    "06.04-R07": {
      "id": "UI-06",
      "priority": "P1",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-06"
    },
    "03.08-R03": {
      "id": "UI-23",
      "priority": "P1",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-23"
    },
    "08.08-R05": {
      "id": "UI-37",
      "priority": "P1",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-37"
    },
    "08.01-R05": {
      "id": "RV-02",
      "priority": "P1",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#RV-02"
    },
    "01.04-R04": {
      "id": "RV-03",
      "priority": "P1",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#RV-03"
    },
    "08.06-R02": {
      "id": "RV-05",
      "priority": "P1",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#RV-05"
    },
    "06.06-R08": {
      "id": "MOB-01",
      "priority": "P1",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#MOB-01"
    },
    "02.12-R02": {
      "id": "UI-21",
      "priority": "P1",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-21"
    },
    "02.07-R06": {
      "id": "UI-19",
      "priority": "P1",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-19"
    },
    "04.16-R04": {
      "id": "UI-26",
      "priority": "P2",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-26"
    },
    "01.09-R03": {
      "id": "UI-09",
      "priority": "P2",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-09"
    },
    "01.03-R05": {
      "id": "UI-04",
      "priority": "P2",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-04"
    },
    "01.05-R04": {
      "id": "UI-14",
      "priority": "P2",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-14"
    },
    "04.19-R04": {
      "id": "UI-10",
      "priority": "P2",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-10"
    },
    "02.02-R07": {
      "id": "UI-18",
      "priority": "P2",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-18"
    },
    "05.07-R04": {
      "id": "UI-12",
      "priority": "P2",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-12"
    },
    "07.04-R09": {
      "id": "UI-08",
      "priority": "P2",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-08"
    },
    "01.15-R04": {
      "id": "UI-17",
      "priority": "P2",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-17"
    },
    "04.23-R03": {
      "id": "UI-28",
      "priority": "P2",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-28"
    },
    "08.06-R03": {
      "id": "UI-32",
      "priority": "P2",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-32"
    },
    "08.03-R05": {
      "id": "UI-38",
      "priority": "P2",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#UI-38"
    }
  },
  "supplement": [
    {
      "id": "08.06-R04",
      "module": "08.06",
      "status": "未满足",
      "task": "RV-06",
      "priority": "P0",
      "detail": "../../../../initiatives/2026-12-15-forma-product/index.html#RV-06",
      "source": "../manual/ui/ui.json",
      "title": "跨页完成一轮后，助手覆盖手改标题",
      "requirement": "助手在 B 页完成一轮后，回到 A 页只选父层，仍应保留手改的子层标题。",
      "reason": "受控模型响应。只切页时保留手改，若在 B 页完成一轮，回 A 页只选父层，标题由「手动改字」变成「新提案」。撤销后重开可恢复。",
      "regression": "对照同页、仅切页、在 B 页完成一轮三组。均应保留手改标题，直接选中标题本身才允许改写。",
      "files": {
        "before": "../manual/ui/turnOnB-before.forma",
        "after": "../manual/ui/turnOnB-after.forma"
      }
    }
  ]
};
