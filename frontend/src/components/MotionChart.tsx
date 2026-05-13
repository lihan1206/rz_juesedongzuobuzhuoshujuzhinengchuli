import { Line } from "react-chartjs-2";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
  Filler,
} from "chart.js";

import type { DataPoint } from "../types";

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend, Filler);

type Props = {
  points: DataPoint[];
  selectedJoint: string;
};

export function MotionChart({ points, selectedJoint }: Props) {
  const filtered = points.filter((item) => item.joint_name === selectedJoint).sort((a, b) => a.frame_number - b.frame_number);
  const labels = filtered.map((item) => `第${item.frame_number}帧`);
  const speed = filtered.map((item, index) => {
    if (index === 0) return 0;
    const prev = filtered[index - 1];
    const dx = item.x - prev.x;
    const dy = item.y - prev.y;
    const dz = item.z - prev.z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  });

  const data = {
    labels,
    datasets: [
      {
        label: "X 轨迹",
        data: filtered.map((item) => item.x),
        borderColor: "#38bdf8",
        backgroundColor: "rgba(56, 189, 248, 0.12)",
        tension: 0.35,
        fill: true,
      },
      {
        label: "Y 轨迹",
        data: filtered.map((item) => item.y),
        borderColor: "#a78bfa",
        backgroundColor: "rgba(167, 139, 250, 0.12)",
        tension: 0.35,
        fill: true,
      },
      {
        label: "Z 轨迹",
        data: filtered.map((item) => item.z),
        borderColor: "#34d399",
        backgroundColor: "rgba(52, 211, 153, 0.12)",
        tension: 0.35,
        fill: true,
      },
      {
        label: "速度",
        data: speed,
        borderColor: "#f59e0b",
        backgroundColor: "rgba(245, 158, 11, 0.12)",
        tension: 0.35,
        fill: true,
      },
    ],
  };

  return <Line data={data} options={{ responsive: true, maintainAspectRatio: false }} />;
}

