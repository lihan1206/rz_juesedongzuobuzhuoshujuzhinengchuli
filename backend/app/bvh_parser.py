from __future__ import annotations

import math
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np


@dataclass
class JointNode:
    name: str
    offset: np.ndarray
    channels: list[str]
    children: list["JointNode"] = field(default_factory=list)
    parent: "JointNode | None" = None
    is_end_site: bool = False


@dataclass
class ParsedBVH:
    format_name: str
    joints: list[str]
    frames: list[int]
    timestamps: list[float | None]
    points: list[dict]
    summary: dict


def _rotation_matrix(axis: str, degrees: float) -> np.ndarray:
    radians = math.radians(degrees)
    c = math.cos(radians)
    s = math.sin(radians)
    if axis == "X":
        return np.array([[1, 0, 0], [0, c, -s], [0, s, c]], dtype=float)
    if axis == "Y":
        return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]], dtype=float)
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]], dtype=float)


def _build_rotation(channel_names: list[str], channel_values: list[float]) -> np.ndarray:
    rotation = np.eye(3)
    for channel_name, value in zip(channel_names, channel_values, strict=False):
        if channel_name.endswith("rotation"):
            rotation = rotation @ _rotation_matrix(channel_name[0].upper(), value)
    return rotation


def _parse_joint(lines: list[str], index: int, parent: JointNode | None) -> tuple[JointNode, int]:
    tokens = lines[index].strip().split()
    keyword = tokens[0]
    name = tokens[1] if keyword != "End" else f"{parent.name}_end"
    joint = JointNode(name=name, offset=np.zeros(3), channels=[], parent=parent, is_end_site=keyword == "End")
    index += 1
    assert lines[index].strip() == "{"
    index += 1
    while index < len(lines):
        raw = lines[index].strip()
        if raw == "}":
            index += 1
            break
        parts = raw.split()
        key = parts[0]
        if key == "OFFSET":
            joint.offset = np.array(list(map(float, parts[1:4])), dtype=float)
            index += 1
        elif key == "CHANNELS":
            joint.channels = parts[2:]
            index += 1
        elif key in {"JOINT", "End"}:
            child, index = _parse_joint(lines, index, joint)
            joint.children.append(child)
        else:
            index += 1
    return joint, index


def _collect_joints(root: JointNode) -> list[JointNode]:
    joints: list[JointNode] = []

    def walk(node: JointNode) -> None:
        joints.append(node)
        for child in node.children:
            walk(child)

    walk(root)
    return joints


def parse_bvh(path: Path) -> ParsedBVH:
    lines = [line.rstrip() for line in path.read_text(encoding="utf-8", errors="ignore").splitlines() if line.strip()]
    if not lines or lines[0].strip() != "HIERARCHY":
        raise ValueError("BVH 文件缺少 HIERARCHY 部分")

    index = 1
    if not lines[index].startswith("ROOT"):
        raise ValueError("BVH 文件缺少 ROOT")
    root, index = _parse_joint(lines, index, None)

    while index < len(lines) and lines[index].strip() != "MOTION":
        index += 1
    if index >= len(lines):
        raise ValueError("BVH 文件缺少 MOTION 部分")

    index += 1
    frames_line = lines[index]
    frames = int(frames_line.split(":")[1].strip())
    index += 1
    frame_time_line = lines[index]
    frame_time = float(frame_time_line.split(":")[1].strip())
    index += 1

    motion_values: list[list[float]] = []
    for line in lines[index:]:
        values = [float(item) for item in line.split()]
        if values:
            motion_values.append(values)

    joints = _collect_joints(root)
    joints_with_channels = [joint for joint in joints if joint.channels]
    expected_channels = sum(len(joint.channels) for joint in joints_with_channels)
    if motion_values and len(motion_values[0]) != expected_channels:
        raise ValueError("BVH 动作数据列数与通道数不一致")

    joint_names = [joint.name for joint in joints if not joint.is_end_site]
    points: list[dict] = []
    timestamps: list[float | None] = [i * frame_time for i in range(len(motion_values))]

    for frame_index, frame_values in enumerate(motion_values):
        cursor = 0
        positions: dict[str, np.ndarray] = {}
        rotations: dict[str, np.ndarray] = {}

        def resolve(node: JointNode, parent_position: np.ndarray, parent_rotation: np.ndarray) -> None:
            nonlocal cursor
            channel_values: list[float] = []
            for _ in node.channels:
                channel_values.append(frame_values[cursor])
                cursor += 1

            translation = np.zeros(3, dtype=float)
            rotation_channels: list[str] = []
            rotation_values: list[float] = []
            for channel_name, value in zip(node.channels, channel_values, strict=False):
                if channel_name.endswith("position"):
                    axis = channel_name[0].upper()
                    translation["XYZ".index(axis)] = value
                elif channel_name.endswith("rotation"):
                    rotation_channels.append(channel_name)
                    rotation_values.append(value)

            local_rotation = _build_rotation(rotation_channels, rotation_values)
            if node.parent is None:
                position = translation + node.offset
                rotation = local_rotation
            else:
                position = parent_position + parent_rotation @ (node.offset + translation)
                rotation = parent_rotation @ local_rotation

            positions[node.name] = position
            rotations[node.name] = rotation

            for child in node.children:
                resolve(child, position, rotation)

        resolve(root, np.zeros(3, dtype=float), np.eye(3))
        for joint_name in joint_names:
            if joint_name in positions:
                position = positions[joint_name]
                points.append(
                    {
                        "frame_number": frame_index,
                        "joint_name": joint_name,
                        "x": float(position[0]),
                        "y": float(position[1]),
                        "z": float(position[2]),
                        "timestamp": timestamps[frame_index],
                    }
                )

    summary = {
        "总帧数": len(motion_values),
        "关节数量": len(joint_names),
        "帧时间": frame_time,
        "通道数": expected_channels,
    }
    return ParsedBVH("bvh", joint_names, list(range(len(motion_values))), timestamps, points, summary)

