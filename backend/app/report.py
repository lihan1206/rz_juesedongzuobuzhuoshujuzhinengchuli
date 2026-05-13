from __future__ import annotations

from html import escape


def build_report_html(file_name: str, summary: dict, analysis: dict) -> str:
    stats_rows = "".join(
        f"<tr><td>{escape(item['关节'])}</td><td>{item['平均速度']}</td><td>{item['最大速度']}</td><td>{item['位移幅度']}</td></tr>"
        for item in analysis.get("关节统计", [])
    )
    anomaly_rows = "".join(
        f"<li>关节 {escape(item['关节'])} 在第 {item['帧号']} 帧出现 {item['速度']} 的速度峰值</li>"
        for item in analysis.get("异常帧", [])
    ) or "<li>未检测到明显异常帧</li>"
    summary_items = "".join(
        f"<li><strong>{escape(str(key))}</strong>：{escape(str(value))}</li>"
        for key, value in summary.items()
    )
    return f"""
<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>{escape(file_name)} - 分析报告</title>
  <style>
    body {{ margin: 0; font-family: Arial, "Microsoft YaHei", sans-serif; background: linear-gradient(180deg, #0f172a 0%, #111827 100%); color: #e5e7eb; }}
    .wrap {{ max-width: 1100px; margin: 0 auto; padding: 40px 20px 56px; }}
    .hero {{ background: linear-gradient(135deg, rgba(14,165,233,.2), rgba(99,102,241,.2)); border: 1px solid rgba(255,255,255,.08); border-radius: 24px; padding: 28px; box-shadow: 0 24px 60px rgba(0,0,0,.25); }}
    .grid {{ display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; margin-top: 20px; }}
    .card {{ background: rgba(15,23,42,.85); border: 1px solid rgba(255,255,255,.08); border-radius: 20px; padding: 20px; }}
    h1,h2,h3 {{ margin-top: 0; }}
    table {{ width: 100%; border-collapse: collapse; }}
    th,td {{ border-bottom: 1px solid rgba(255,255,255,.1); padding: 10px 8px; text-align: left; }}
    .tag {{ display: inline-block; padding: 6px 12px; border-radius: 999px; background: rgba(59,130,246,.18); color: #93c5fd; margin-right: 8px; }}
    ul {{ line-height: 1.9; }}
  </style>
</head>
<body>
  <div class="wrap">
    <div class="hero">
      <span class="tag">动作分析报告</span>
      <h1>{escape(file_name)}</h1>
      <p>报告基于真实上传文件解析结果生成，展示动作类型、关节速度、异常帧与预处理摘要。</p>
    </div>
    <div class="grid">
      <div class="card">
        <h2>文件摘要</h2>
        <ul>{summary_items}</ul>
      </div>
      <div class="card">
        <h2>分析结论</h2>
        <p><strong>动作类型：</strong>{escape(str(analysis.get("动作类型", "未知")))}<br />
        <strong>平均速度：</strong>{analysis.get("平均速度", 0)}<br />
        <strong>最大速度：</strong>{analysis.get("最大速度", 0)}</p>
        <p>{escape(str(analysis.get("建议", "")))}</p>
      </div>
    </div>
    <div class="grid">
      <div class="card">
        <h2>关节统计</h2>
        <table>
          <thead><tr><th>关节</th><th>平均速度</th><th>最大速度</th><th>位移幅度</th></tr></thead>
          <tbody>{stats_rows}</tbody>
        </table>
      </div>
      <div class="card">
        <h2>异常帧</h2>
        <ul>{anomaly_rows}</ul>
      </div>
    </div>
  </div>
</body>
</html>
"""

