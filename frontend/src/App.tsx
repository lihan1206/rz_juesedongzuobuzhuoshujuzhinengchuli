import { useEffect, useState } from "react";
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  Col,
  ConfigProvider,
  Drawer,
  Empty,
  Form,
  Input,
  Layout,
  List,
  Modal,
  Row,
  Select,
  Space,
  Spin,
  Statistic,
  Tabs,
  Tag,
  Typography,
  Upload,
  message,
  Slider,
} from "antd";
import axios from "axios";
import {
  DashboardOutlined,
  DeleteOutlined,
  EditOutlined,
  ExclamationCircleFilled,
  FileTextOutlined,
  LogoutOutlined,
  PauseCircleOutlined,
  PlayCircleOutlined,
  PlusOutlined,
  SafetyOutlined,
  UploadOutlined,
} from "@ant-design/icons";

import api from "./api";
import { MotionChart } from "./components/MotionChart";
import { MotionScene } from "./components/MotionScene";
import type { Dashboard, FilePreview, MotionFile, Project, User, AnalysisResult } from "./types";

const { Header, Sider, Content } = Layout;
const { Title, Text, Paragraph } = Typography;

type AuthMode = "login" | "register";
type DeleteTarget =
  | { type: "project"; id: number; name: string }
  | { type: "file"; id: number; name: string }
  | null;

type SectionKey = "overview" | "upload" | "files" | "detail" | "visual";

const sectionLabels: Record<SectionKey, string> = {
  overview: "数据总览",
  upload: "文件上传",
  files: "文件管理",
  detail: "文件详情",
  visual: "可视分析",
};

function getErrorMessage(error: unknown) {
  if (axios.isAxiosError(error)) {
    return (error.response?.data as { detail?: string; message?: string })?.detail || "请求失败，请稍后再试";
  }
  return "请求失败，请稍后再试";
}

function formatDate(value?: string) {
  return value ? new Date(value).toLocaleString("zh-CN") : "--";
}

export default function App() {
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const [user, setUser] = useState<User | null>(null);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [files, setFiles] = useState<MotionFile[]>([]);
  const [currentProjectId, setCurrentProjectId] = useState<number | null>(null);
  const [currentFileId, setCurrentFileId] = useState<number | null>(null);
  const [preview, setPreview] = useState<FilePreview | null>(null);
  const [reportHtml, setReportHtml] = useState("");
  const [reportOpen, setReportOpen] = useState(false);
  const [projectDrawerOpen, setProjectDrawerOpen] = useState(false);
  const [projectEditing, setProjectEditing] = useState<Project | null>(null);
  const [projectForm] = Form.useForm();
  const [authForm] = Form.useForm();
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [bootstrapReady, setBootstrapReady] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [analysisRunning, setAnalysisRunning] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget>(null);
  const [playing, setPlaying] = useState(false);
  const [frameIndex, setFrameIndex] = useState(0);
  const [selectedJoint, setSelectedJoint] = useState("");
  const [activeSection, setActiveSection] = useState<SectionKey>("overview");

  async function loadBootstrap() {
    const [meRes, dashboardRes, projectRes] = await Promise.all([
      api.get<User>("/auth/me"),
      api.get<Dashboard>("/dashboard"),
      api.get<Project[]>("/projects"),
    ]);
    setUser(meRes.data);
    setDashboard(dashboardRes.data);
    setProjects(projectRes.data);
    setBootstrapReady(true);
    setCurrentProjectId((prev) => prev ?? projectRes.data[0]?.id ?? null);
  }

  async function loadFiles(projectId: number) {
    const res = await api.get<MotionFile[]>(`/projects/${projectId}/files`);
    setFiles(res.data);
    setCurrentFileId(res.data[0]?.id ?? null);
  }

  async function loadPreview(fileId: number) {
    const res = await api.get<FilePreview>(`/files/${fileId}/preview`);
    setPreview(res.data);
    setSelectedJoint(res.data.joints[0] || "");
    setFrameIndex(0);
  }

  useEffect(() => {
    const token = localStorage.getItem("motionlab_token");
    if (!token) {
      setLoading(false);
      return;
    }
    loadBootstrap()
      .catch((error) => {
        message.error(getErrorMessage(error));
        localStorage.removeItem("motionlab_token");
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!bootstrapReady || currentProjectId == null) return;
    loadFiles(currentProjectId).catch((error) => message.error(getErrorMessage(error)));
  }, [bootstrapReady, currentProjectId]);

  useEffect(() => {
    if (currentFileId == null) {
      setPreview(null);
      return;
    }
    loadPreview(currentFileId).catch((error) => {
      setPreview(null);
      message.error(getErrorMessage(error));
    });
  }, [currentFileId]);

  useEffect(() => {
    if (!playing || !preview?.frames.length) return;
    const timer = window.setInterval(() => {
      setFrameIndex((current) => (current + 1 >= preview.frames.length ? 0 : current + 1));
    }, 350);
    return () => window.clearInterval(timer);
  }, [playing, preview?.frames.length]);

  async function handleAuth(values: { account?: string; password?: string; username?: string; email?: string }) {
    try {
      setLoading(true);
      if (authMode === "login") {
        const res = await api.post<{ access_token: string; user: User }>("/auth/login", {
          account: values.account,
          password: values.password,
        });
        localStorage.setItem("motionlab_token", res.data.access_token);
        message.success("登录成功");
      } else {
        const res = await api.post<{ access_token: string; user: User }>("/auth/register", {
          username: values.username,
          email: values.email,
          password: values.password,
        });
        localStorage.setItem("motionlab_token", res.data.access_token);
        message.success("注册成功");
      }
      await loadBootstrap();
    } catch (error) {
      message.error(getErrorMessage(error));
      localStorage.removeItem("motionlab_token");
    } finally {
      setLoading(false);
    }
  }

  async function handleLogout() {
    localStorage.removeItem("motionlab_token");
    setUser(null);
    setDashboard(null);
    setProjects([]);
    setFiles([]);
    setPreview(null);
    setCurrentProjectId(null);
    setCurrentFileId(null);
    setBootstrapReady(false);
    message.success("已退出登录");
  }

  async function handleSaveProject(values: { name: string; description?: string }) {
    try {
      if (projectEditing) {
        await api.patch(`/projects/${projectEditing.id}`, values);
        message.success("项目已更新");
      } else {
        await api.post("/projects", values);
        message.success("项目已创建");
      }
      setProjectDrawerOpen(false);
      setProjectEditing(null);
      projectForm.resetFields();
      const res = await api.get<Project[]>("/projects");
      setProjects(res.data);
      setCurrentProjectId(res.data[0]?.id ?? null);
      const dashboardRes = await api.get<Dashboard>("/dashboard");
      setDashboard(dashboardRes.data);
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  }

  async function handleUpload() {
    if (!currentProjectId) {
      message.warning("请先选择一个项目");
      return;
    }
    if (!pendingFile) {
      message.warning("请先选择 CSV 或 BVH 文件");
      return;
    }
    try {
      setUploading(true);
      const formData = new FormData();
      formData.append("file", pendingFile);
      await api.post(`/projects/${currentProjectId}/files`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      message.success("文件已上传并完成解析");
      setPendingFile(null);
      await loadFiles(currentProjectId);
      const dashboardRes = await api.get<Dashboard>("/dashboard");
      setDashboard(dashboardRes.data);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setUploading(false);
    }
  }

  async function handleRunAnalysis(fileId = currentFileId) {
    if (!fileId) return;
    try {
      setAnalysisRunning(true);
      await api.post(`/files/${fileId}/analysis`);
      message.success("分析完成");
      await loadPreview(fileId);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setAnalysisRunning(false);
    }
  }

  async function handleOpenReport() {
    if (!currentFileId) return;
    try {
      const res = await api.get(`/files/${currentFileId}/report`, { responseType: "text" });
      setReportHtml(res.data);
      setReportOpen(true);
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      if (deleteTarget.type === "project") {
        await api.delete(`/projects/${deleteTarget.id}`);
        message.success("项目已删除");
      } else {
        await api.delete(`/files/${deleteTarget.id}`);
        message.success("文件已删除");
      }
      const projectRes = await api.get<Project[]>("/projects");
      setProjects(projectRes.data);
      setCurrentProjectId(projectRes.data[0]?.id ?? null);
      const dashboardRes = await api.get<Dashboard>("/dashboard");
      setDashboard(dashboardRes.data);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setDeleteTarget(null);
    }
  }

  const currentAnalysis: AnalysisResult | null = preview?.analysis?.[0] || null;
  const currentJoint = selectedJoint || preview?.joints?.[0] || "";
  const currentFrame = preview?.frames[frameIndex] ?? 0;

  if (loading) {
    return (
      <ConfigProvider theme={{ token: { colorPrimary: "#3b82f6", borderRadius: 16, fontFamily: '"Microsoft YaHei", sans-serif' } }}>
        <div className="page-shell">
          <div className="auth-shell">
            <Spin size="large" />
          </div>
        </div>
      </ConfigProvider>
    );
  }

  if (!user) {
    return (
      <ConfigProvider theme={{ token: { colorPrimary: "#3b82f6", borderRadius: 16, fontFamily: '"Microsoft YaHei", sans-serif' } }}>
        <div className="page-shell">
          <div className="auth-shell">
            <Card className="auth-card">
              <div className="auth-hero">
                <Badge count="中文工作台" color="#0ea5e9" />
                <Title level={2} style={{ marginTop: 16, marginBottom: 8, color: "#0f172a" }}>
                  角色动作捕捉数据智能处理与分析系统
                </Title>
                <Paragraph style={{ color: "#475569", marginBottom: 0 }}>
                  登录后即可上传 CSV / BVH 动作文件，查看骨架轨迹、动作曲线和规则分析报告。
                </Paragraph>
              </div>
              <Tabs
                activeKey={authMode}
                onChange={(key) => setAuthMode(key as AuthMode)}
                items={[
                  {
                    key: "login",
                    label: "登录",
                    children: (
                      <Form layout="vertical" form={authForm} onFinish={handleAuth}>
                        <Form.Item name="account" label="账号" rules={[{ required: true, message: "请输入邮箱或用户名" }]}>
                          <Input size="large" placeholder="请输入邮箱或用户名" />
                        </Form.Item>
                        <Form.Item name="password" label="密码" rules={[{ required: true, message: "请输入密码" }]}>
                          <Input.Password size="large" placeholder="请输入密码" />
                        </Form.Item>
                        <Button type="primary" htmlType="submit" block size="large">
                          登录系统
                        </Button>
                      </Form>
                    ),
                  },
                  {
                    key: "register",
                    label: "注册",
                    children: (
                      <Form layout="vertical" form={authForm} onFinish={handleAuth}>
                        <Form.Item name="username" label="用户名" rules={[{ required: true, message: "请输入用户名" }]}>
                          <Input size="large" placeholder="请输入用户名" />
                        </Form.Item>
                        <Form.Item name="email" label="邮箱" rules={[{ required: true, message: "请输入邮箱" }]}>
                          <Input size="large" placeholder="请输入邮箱" />
                        </Form.Item>
                        <Form.Item name="password" label="密码" rules={[{ required: true, message: "请输入密码" }]}>
                          <Input.Password size="large" placeholder="请输入密码" />
                        </Form.Item>
                        <Button type="primary" htmlType="submit" block size="large">
                          创建账号
                        </Button>
                      </Form>
                    ),
                  },
                ]}
              />
            </Card>
          </div>
        </div>
      </ConfigProvider>
    );
  }

  return (
    <ConfigProvider
      theme={{
        token: {
          colorPrimary: "#3b82f6",
          colorBgLayout: "#f5f8fc",
          colorBgContainer: "#ffffff",
          colorText: "#0f172a",
          colorBorder: "rgba(148, 163, 184, 0.28)",
          borderRadius: 16,
          fontFamily: '"Microsoft YaHei", sans-serif',
        },
      }}
    >
      <div className="page-shell">
        <Layout className="app-layout">
          <Sider width={290} className="sidebar" breakpoint="lg" collapsedWidth={0}>
            <div className="sidebar-brand">
              <div className="brand-badge">MotionLab</div>
              <Title level={4} style={{ color: "#0f172a", margin: "16px 0 0" }}>
                角色动作捕捉数据智能处理与分析系统
              </Title>
                 </div>

            <Card className="sidebar-card" bordered={false}>
              <Space direction="vertical" size={12} style={{ width: "100%" }}>
                <Space align="start">
                  <Avatar size={48} icon={<SafetyOutlined />} style={{ background: "#2563eb" }} />
                  <div>
                    <Text strong style={{ color: "#0f172a", display: "block" }}>
                      {user.username}
                    </Text>
                    <Text style={{ color: "#64748b" }}>{user.email}</Text>
                    <div style={{ marginTop: 8 }}>
                      <Tag color={user.role === "admin" ? "geekblue" : "cyan"}>{user.role === "admin" ? "管理员" : "普通用户"}</Tag>
                    </div>
                  </div>
                </Space>
                <Button icon={<LogoutOutlined />} onClick={handleLogout} block>
                  退出登录
                </Button>
              </Space>
            </Card>

            <nav className="sidebar-section">
              <div className="section-title">功能导航</div>
              <div className="nav-list">
                {[
                  { key: "overview", label: "数据总览", icon: <DashboardOutlined /> },
                  { key: "upload", label: "文件上传", icon: <UploadOutlined /> },
                  { key: "files", label: "文件管理", icon: <FileTextOutlined /> },
                  { key: "detail", label: "文件详情", icon: <SafetyOutlined /> },
                  { key: "visual", label: "可视分析", icon: <PlayCircleOutlined /> },
                ].map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    className={`nav-item ${activeSection === item.key ? "active" : ""}`}
                    onClick={() => setActiveSection(item.key as SectionKey)}
                  >
                    <span className="nav-icon">{item.icon}</span>
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </nav>

            <div className="sidebar-section">
              <div className="section-title">项目列表</div>
              <List
                dataSource={projects}
                locale={{ emptyText: <Empty description="暂无项目" image={Empty.PRESENTED_IMAGE_SIMPLE} /> }}
                renderItem={(item) => (
                  <List.Item
                    className={`project-item ${currentProjectId === item.id ? "active" : ""}`}
                    onClick={() => setCurrentProjectId(item.id)}
                    actions={[
                      <Button
                        key="edit"
                        size="small"
                        type="text"
                        icon={<EditOutlined />}
                        onClick={(event) => {
                          event.stopPropagation();
                          setProjectEditing(item);
                          projectForm.setFieldsValue(item);
                          setProjectDrawerOpen(true);
                        }}
                      />,
                      <Button
                        key="delete"
                        size="small"
                        type="text"
                        danger
                        icon={<DeleteOutlined />}
                        onClick={(event) => {
                          event.stopPropagation();
                          setDeleteTarget({ type: "project", id: item.id, name: item.name });
                        }}
                      />,
                    ]}
                  >
                    <List.Item.Meta title={<span style={{ color: "#0f172a" }}>{item.name}</span>} description={<span className="muted">{item.description || "无描述"}</span>} />
                  </List.Item>
                )}
              />
            </div>
          </Sider>

          <Layout>
            <Header className="app-header">
              <Space style={{ justifyContent: "space-between", width: "100%" }} wrap>
                <div>
                  <Title level={3} style={{ color: "#0f172a", margin: 0 }}>
                    角色动作捕捉数据智能处理与分析系统
                  </Title>
                  <Text className="muted">支持 CSV / BVH 文件上传、预处理、可视化与规则分析。</Text>
                </div>
                <Space>
                  <Button type="primary" icon={<PlusOutlined />} onClick={() => {
                    projectForm.resetFields();
                    setProjectEditing(null);
                    setProjectDrawerOpen(true);
                  }}>
                    新建项目
                  </Button>
                </Space>
              </Space>
            </Header>

            <Content className="content-shell">
              <Row gutter={[16, 16]} style={{ display: activeSection === "overview" ? undefined : "none" }}>
                <Col xs={24} lg={6}>
                  <Card className="stat-card"><Statistic title="项目数量" value={dashboard?.project_count || 0} prefix={<DashboardOutlined />} /></Card>
                </Col>
                <Col xs={24} lg={6}>
                  <Card className="stat-card"><Statistic title="文件数量" value={dashboard?.file_count || 0} prefix={<FileTextOutlined />} /></Card>
                </Col>
                <Col xs={24} lg={6}>
                  <Card className="stat-card"><Statistic title="分析次数" value={dashboard?.analysis_count || 0} prefix={<Badge status="processing" />} /></Card>
                </Col>
                <Col xs={24} lg={6}>
                  <Card className="stat-card"><Statistic title="账号身份" value={user.role === "admin" ? "管理员" : "普通用户"} prefix={<SafetyOutlined />} /></Card>
                </Col>
              </Row>

              <Row gutter={[16, 16]} style={{ marginTop: 8, display: activeSection === "upload" || activeSection === "files" ? undefined : "none" }}>
                <Col xs={24} xl={24} style={{ display: activeSection === "upload" ? undefined : "none" }}>
                  <Card className="panel-card" title={<Space><UploadOutlined /><span>文件上传</span></Space>} extra={<Text className="muted">仅支持 CSV / BVH</Text>}>
                    <Space direction="vertical" size={16} style={{ width: "100%" }}>
                      <div>
                        <Text className="muted">当前项目</Text>
                        <Select
                          value={currentProjectId ?? undefined}
                          placeholder="请选择项目"
                          style={{ width: "100%", marginTop: 8 }}
                          onChange={(value) => setCurrentProjectId(value)}
                          options={projects.map((item) => ({ label: item.name, value: item.id }))}
                        />
                      </div>
                      <Upload
                        beforeUpload={(file) => {
                          setPendingFile(file);
                          return false;
                        }}
                        maxCount={1}
                        fileList={pendingFile ? [{ uid: "1", name: pendingFile.name, status: "done" }] : []}
                        onRemove={() => setPendingFile(null)}
                      >
                        <Button icon={<UploadOutlined />}>选择文件</Button>
                      </Upload>
                      <Button type="primary" onClick={handleUpload} loading={uploading}>
                        上传并解析
                      </Button>
                    </Space>
                  </Card>
                </Col>

                <Col xs={24} xl={24} style={{ display: activeSection === "files" ? undefined : "none" }}>
                  <Card className="panel-card" title={<Space><FileTextOutlined /><span>文件列表</span></Space>}>
                    {files.length === 0 ? (
                      <Empty description="当前项目下暂无文件" />
                    ) : (
                      <List
                        dataSource={files}
                        renderItem={(item) => (
                          <List.Item
                            className={`file-item ${currentFileId === item.id ? "active" : ""}`}
                            actions={[
                              <Button
                                key="analysis"
                                size="small"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  handleRunAnalysis(item.id);
                                }}
                              >
                                重新分析
                              </Button>,
                              <Button
                                key="delete"
                                size="small"
                                danger
                                icon={<DeleteOutlined />}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  setDeleteTarget({ type: "file", id: item.id, name: item.original_name });
                                }}
                              >
                                删除
                              </Button>,
                            ]}
                            onClick={() => setCurrentFileId(item.id)}
                          >
                            <List.Item.Meta
                              title={
                                <Space>
                                  <Text strong>{item.original_name}</Text>
                                  <Tag color={item.file_type === "csv" ? "blue" : "purple"}>{item.file_type.toUpperCase()}</Tag>
                                  <Tag color="green">{item.status}</Tag>
                                </Space>
                              }
                              description={
                                <Space wrap>
                                  <Text className="muted">上传时间：{formatDate(item.upload_time)}</Text>
                                  <Text className="muted">帧数：{String(item.summary?.["总帧数"] ?? "--")}</Text>
                                  <Text className="muted">关节：{String(item.summary?.["关节数量"] ?? "--")}</Text>
                                </Space>
                              }
                            />
                          </List.Item>
                        )}
                      />
                    )}
                  </Card>
                </Col>
              </Row>

              <Row gutter={[16, 16]} style={{ marginTop: 8, display: activeSection === "detail" || activeSection === "visual" ? undefined : "none" }}>
                <Col xs={24} xl={24} style={{ display: activeSection === "detail" ? undefined : "none" }}>
                  <Card className="panel-card" title="文件信息">
                    {!preview ? (
                      <Empty description="请选择一个文件进行预览" />
                    ) : (
                      <Space direction="vertical" size={16} style={{ width: "100%" }}>
                        <div className="detail-box">
                          <Text className="muted">文件说明</Text>
                          <Title level={5} style={{ color: "#0f172a", marginTop: 8 }}>{preview.file.original_name}</Title>
                          <Paragraph style={{ color: "#475569", marginBottom: 0 }}>{preview.summary_text}</Paragraph>
                        </div>

                        <Row gutter={[12, 12]}>
                          {Object.entries(preview.metrics).map(([label, value]) => (
                            <Col span={12} key={label}>
                              <Card size="small" className="mini-card">
                                <Text className="muted">{label}</Text>
                                <Title level={5} style={{ margin: "8px 0 0", color: "#0f172a" }}>{String(value)}</Title>
                              </Card>
                            </Col>
                          ))}
                        </Row>

                        <Space wrap>
                          <Button type="primary" onClick={() => handleRunAnalysis()} loading={analysisRunning}>
                            重新执行分析
                          </Button>
                          <Button onClick={handleOpenReport}>生成报告</Button>
                        </Space>
                      </Space>
                    )}
                  </Card>
                </Col>

                <Col xs={24} xl={24} style={{ display: activeSection === "visual" ? undefined : "none" }}>
                  <Card className="panel-card" title={<Space><DashboardOutlined /><span>预览与可视化</span></Space>}>
                    {!preview ? (
                      <Empty description="还没有可视化数据" />
                    ) : (
                      <Tabs
                        items={[
                          {
                            key: "chart",
                            label: "动作曲线",
                            children: (
                              <Space direction="vertical" size={16} style={{ width: "100%" }}>
                                <Select
                                  value={currentJoint}
                                  onChange={(value) => setSelectedJoint(value)}
                                  options={preview.joints.map((joint) => ({ label: joint, value: joint }))}
                                  style={{ width: 260 }}
                                />
                                <div className="chart-box">
                                  <MotionChart points={preview.points} selectedJoint={currentJoint} />
                                </div>
                              </Space>
                            ),
                          },
                          {
                            key: "scene",
                            label: "三维骨架",
                            children: (
                              <Space direction="vertical" size={16} style={{ width: "100%" }}>
                                <Space align="center" wrap>
                                  <Button icon={playing ? <PauseCircleOutlined /> : <PlayCircleOutlined />} onClick={() => setPlaying((value) => !value)}>
                                    {playing ? "暂停" : "播放"}
                                  </Button>
                                  <Text className="muted">当前帧：第 {currentFrame} 帧</Text>
                                </Space>
                                <Slider
                                  min={0}
                                  max={Math.max((preview.frames.length || 1) - 1, 0)}
                                  value={frameIndex}
                                  onChange={(value) => {
                                    setPlaying(false);
                                    setFrameIndex(value);
                                  }}
                                />
                                <MotionScene points={preview.points} frameNumber={currentFrame} />
                              </Space>
                            ),
                          },
                          {
                            key: "analysis",
                            label: "分析结果",
                            children: currentAnalysis ? (
                              <Row gutter={[16, 16]}>
                                <Col xs={24} lg={10}>
                                  <Card className="analysis-card">
                                    <Text className="muted">动作类型</Text>
                                    <Title level={4} style={{ color: "#0f172a", marginTop: 8 }}>{currentAnalysis.result_data.动作类型}</Title>
                                    <Paragraph style={{ color: "#475569" }}>{currentAnalysis.result_data.建议}</Paragraph>
                                    <Space wrap>
                                      <Tag color="blue">平均速度 {currentAnalysis.result_data.平均速度}</Tag>
                                      <Tag color="gold">最大速度 {currentAnalysis.result_data.最大速度}</Tag>
                                    </Space>
                                  </Card>
                                </Col>
                                <Col xs={24} lg={14}>
                                  <Card className="analysis-card">
                                    <Title level={5} style={{ color: "#0f172a" }}>关节统计</Title>
                                    <List
                                      dataSource={currentAnalysis.result_data.关节统计}
                                      renderItem={(item) => (
                                        <List.Item>
                                          <List.Item.Meta
                                            title={<span style={{ color: "#0f172a" }}>{item.关节}</span>}
                                            description={<Text className="muted">平均速度 {item.平均速度} · 最大速度 {item.最大速度} · 位移幅度 {item.位移幅度}</Text>}
                                          />
                                        </List.Item>
                                      )}
                                    />
                                    <Title level={5} style={{ color: "#0f172a" }}>异常帧</Title>
                                    {currentAnalysis.result_data.异常帧.length === 0 ? (
                                      <Text className="muted">未检测到明显异常。</Text>
                                    ) : (
                                      <List
                                        dataSource={currentAnalysis.result_data.异常帧}
                                        renderItem={(item) => (
                                          <List.Item>
                                            <Text style={{ color: "#0f172a" }}>
                                              关节 {item.关节} · 第 {item.帧号} 帧 · 速度 {item.速度}
                                            </Text>
                                          </List.Item>
                                        )}
                                      />
                                    )}
                                  </Card>
                                </Col>
                              </Row>
                            ) : (
                              <Empty description="尚未生成分析结果" />
                            ),
                          },
                        ]}
                      />
                    )}
                  </Card>
                </Col>
              </Row>
            </Content>
          </Layout>
        </Layout>

        <Drawer
          open={projectDrawerOpen}
          onClose={() => {
            setProjectDrawerOpen(false);
            setProjectEditing(null);
            projectForm.resetFields();
          }}
          title={projectEditing ? "编辑项目" : "新建项目"}
          width={520}
        >
          <Form layout="vertical" form={projectForm} onFinish={handleSaveProject} initialValues={projectEditing || undefined}>
            <Form.Item name="name" label="项目名称" rules={[{ required: true, message: "请输入项目名称" }]}>
              <Input placeholder="请输入项目名称" />
            </Form.Item>
            <Form.Item name="description" label="项目描述">
              <Input.TextArea rows={5} placeholder="请输入项目描述" />
            </Form.Item>
            <Button type="primary" htmlType="submit" block>
              保存项目
            </Button>
          </Form>
        </Drawer>

        <Modal
          className="delete-confirm-modal"
          open={Boolean(deleteTarget)}
          onCancel={() => setDeleteTarget(null)}
          onOk={confirmDelete}
          okText="确认删除"
          cancelText="取消"
          okButtonProps={{ danger: true }}
          centered
          width={520}
        >
          <div className="delete-modal">
            <div className="delete-icon">
              <ExclamationCircleFilled />
            </div>
            <Title level={4} style={{ color: "#0f172a", marginTop: 16 }}>确认删除</Title>
            <Paragraph style={{ color: "#475569" }}>
              {deleteTarget?.type === "project"
                ? `删除项目「${deleteTarget.name}」后，项目下的所有文件、点位数据和分析结果都将一并移除。`
                : `删除文件「${deleteTarget?.name}」后，相关预处理结果、分析记录和报告将无法恢复。`}
            </Paragraph>
            <Alert
              type="warning"
              showIcon
              message="请再次确认"
              description="这个操作会直接移除数据库中的对应记录，建议确认不再需要后再执行。"
            />
          </div>
        </Modal>

        <Modal
          open={reportOpen}
          onCancel={() => setReportOpen(false)}
          footer={null}
          width="90%"
          centered
          title="分析报告"
          styles={{ body: { padding: 0, height: "80vh" } }}
        >
          <iframe title="分析报告" srcDoc={reportHtml} style={{ width: "100%", height: "100%", border: "none" }} />
        </Modal>
      </div>
    </ConfigProvider>
  );
}
