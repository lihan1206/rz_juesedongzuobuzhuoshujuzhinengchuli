from __future__ import annotations

from collections import defaultdict
import statistics

import numpy as np


def analyze_motion(points: list[dict], frame_time: float | None = None) -> dict:
    grouped: dict[str, list[dict]] = defaultdict(list)
    for point in points:
        grouped[point["joint_name"]].append(point)

    joint_stats = []
    all_speeds = []
    anomaly_frames: list[dict] = []

    for joint_name, rows in grouped.items():
        rows = sorted(rows, key=lambda item: item["frame_number"])
        if len(rows) < 2:
            continue
        coords = np.array([[row["x"], row["y"], row["z"]] for row in rows], dtype=float)
        deltas = np.diff(coords, axis=0)
        distances = np.linalg.norm(deltas, axis=1)
        speed = distances / (frame_time or 1.0)
        all_speeds.extend(speed.tolist())
        joint_stats.append(
            {
                "关节": joint_name,
                "平均速度": round(float(np.mean(speed)), 4),
                "最大速度": round(float(np.max(speed)), 4),
                "位移幅度": round(float(np.ptp(coords, axis=0).mean()), 4),
            }
        )

        threshold = float(np.mean(speed) + 2.0 * np.std(speed)) if len(speed) > 1 else float(speed[0])
        for index, value in enumerate(speed, start=1):
            if value > threshold and threshold > 0:
                anomaly_frames.append(
                    {
                        "关节": joint_name,
                        "帧号": int(rows[index]["frame_number"]),
                        "速度": round(float(value), 4),
                        "原因": "速度超过动态阈值",
                    }
                )

    avg_speed = float(np.mean(all_speeds)) if all_speeds else 0.0
    max_speed = float(np.max(all_speeds)) if all_speeds else 0.0
    motion_type = "稳定姿态"
    if avg_speed > 2.0 or max_speed > 4.0:
        motion_type = "快速运动"
    elif avg_speed > 0.6:
        motion_type = "持续运动"

    if any(item["位移幅度"] > 15 for item in joint_stats):
        motion_type = "大幅度运动"

    if any(item["关节"].lower().find("foot") >= 0 for item in joint_stats) and max_speed > 3.0:
        motion_type = "疑似跳跃"

    result = {
        "动作类型": motion_type,
        "平均速度": round(avg_speed, 4),
        "最大速度": round(max_speed, 4),
        "关节统计": joint_stats,
        "异常帧": anomaly_frames,
        "建议": _build_suggestion(motion_type, anomaly_frames),
    }
    return result


def _build_suggestion(motion_type: str, anomaly_frames: list[dict]) -> str:
    if motion_type == "疑似跳跃":
        return "建议重点查看落地前后帧的关节速度变化。"
    if anomaly_frames:
        return "建议检查异常帧对应的动作片段，确认是否存在采集抖动或动作失真。"
    if motion_type == "稳定姿态":
        return "当前动作较平稳，可作为基准动作参考。"
    return "动作整体正常，可结合业务场景继续细分分析。"

