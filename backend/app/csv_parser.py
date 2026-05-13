from __future__ import annotations

from dataclasses import dataclass
import re
from pathlib import Path

import pandas as pd


@dataclass
class ParsedMotion:
    format_name: str
    joints: list[str]
    frames: list[int]
    timestamps: list[float | None]
    points: list[dict]
    summary: dict


def _extract_time_column(columns: list[str]) -> str | None:
    candidates = ("time", "timestamp", "frame_time", "frame", "t")
    for column in columns:
        normalized = column.strip().lower()
        if normalized in candidates:
            return column
    return None


def _group_xyz_columns(columns: list[str]) -> dict[str, dict[str, str]]:
    groups: dict[str, dict[str, str]] = {}
    patterns = [
        (re.compile(r"(.+?)[_\-. ]?x$", re.I), "x"),
        (re.compile(r"(.+?)[_\-. ]?y$", re.I), "y"),
        (re.compile(r"(.+?)[_\-. ]?z$", re.I), "z"),
    ]
    for column in columns:
        if column.lower() in {"time", "timestamp", "frame", "frame_time", "t"}:
            continue
        for pattern, axis in patterns:
            match = pattern.match(column)
            if match:
                key = match.group(1).strip("_-. ").strip()
                groups.setdefault(key, {})[axis] = column
                break
    return {key: axes for key, axes in groups.items() if {"x", "y", "z"}.issubset(axes)}


def parse_csv(path: Path) -> ParsedMotion:
    frame = pd.read_csv(path)
    if frame.empty:
        raise ValueError("CSV 文件没有可用数据")

    time_column = _extract_time_column(frame.columns.tolist())
    numeric = frame.select_dtypes(include="number").copy()
    groups = _group_xyz_columns(numeric.columns.tolist())
    frames = list(range(len(frame)))
    timestamps = frame[time_column].tolist() if time_column else [None] * len(frame)
    points: list[dict] = []

    if groups:
        joints = list(groups.keys())
        for index, row in frame.iterrows():
            timestamp = float(row[time_column]) if time_column else None
            for joint_name, axes in groups.items():
                points.append(
                    {
                        "frame_number": int(index),
                        "joint_name": joint_name,
                        "x": float(row[axes["x"]]),
                        "y": float(row[axes["y"]]),
                        "z": float(row[axes["z"]]),
                        "timestamp": timestamp,
                    }
                )
    else:
        joints = ["root"]
        xyz_columns = [col for col in numeric.columns.tolist() if col != time_column]
        if len(xyz_columns) < 3:
            raise ValueError("CSV 至少需要包含三个数值列，或使用 *_x/*_y/*_z 结构")
        x_col, y_col, z_col = xyz_columns[:3]
        for index, row in frame.iterrows():
            timestamp = float(row[time_column]) if time_column else None
            points.append(
                {
                    "frame_number": int(index),
                    "joint_name": "root",
                    "x": float(row[x_col]),
                    "y": float(row[y_col]),
                    "z": float(row[z_col]),
                    "timestamp": timestamp,
                }
            )

    summary = {
        "总帧数": len(frames),
        "关节数量": len(joints),
        "时间列": time_column or "未识别",
        "数值列": len(numeric.columns),
    }
    return ParsedMotion("csv", joints, frames, timestamps, points, summary)

