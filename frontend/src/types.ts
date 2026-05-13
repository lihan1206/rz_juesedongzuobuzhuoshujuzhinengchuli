export type User = {
  id: number;
  username: string;
  email: string;
  role: string;
  created_at: string;
};

export type Project = {
  id: number;
  user_id: number;
  name: string;
  description: string;
  created_at: string;
};

export type MotionFile = {
  id: number;
  project_id: number;
  filename: string;
  original_name: string;
  file_type: "csv" | "bvh";
  status: string;
  summary: Record<string, unknown>;
  upload_time: string;
};

export type DataPoint = {
  frame_number: number;
  joint_name: string;
  x: number;
  y: number;
  z: number;
  timestamp: number | null;
};

export type AnalysisResult = {
  id: number;
  file_id: number;
  analysis_type: string;
  result_data: {
    动作类型: string;
    平均速度: number;
    最大速度: number;
    关节统计: Array<{ 关节: string; 平均速度: number; 最大速度: number; 位移幅度: number }>;
    异常帧: Array<{ 关节: string; 帧号: number; 速度: number; 原因: string }>;
    建议: string;
  };
  created_at: string;
};

export type FilePreview = {
  file: MotionFile;
  joints: string[];
  frames: number[];
  points: DataPoint[];
  analysis: AnalysisResult[];
  metrics: Record<string, number | string>;
  summary_text: string;
};

export type Dashboard = {
  user_count: number;
  project_count: number;
  file_count: number;
  analysis_count: number;
  recent_projects: Project[];
  recent_files: MotionFile[];
};

