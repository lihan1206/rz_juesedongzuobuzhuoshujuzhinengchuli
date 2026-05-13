import { Component, ReactNode } from "react";
import { Alert, Button, Result } from "antd";

type Props = {
  children: ReactNode;
};

type State = {
  error: Error | null;
};

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  render() {
    if (!this.state.error) {
      return this.props.children;
    }

    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, background: "#f5f8fc" }}>
        <Result
          status="warning"
          title="页面加载遇到问题"
          subTitle="前端渲染时出现异常，请刷新页面或重新登录。"
          extra={
            <>
              <Alert
                type="error"
                showIcon
                message="错误信息"
                description={this.state.error.message}
                style={{ marginBottom: 16, textAlign: "left" }}
              />
              <Button
                type="primary"
                onClick={() => {
                  localStorage.removeItem("motionlab_token");
                  window.location.reload();
                }}
              >
                重新登录
              </Button>
            </>
          }
        />
      </div>
    );
  }
}

