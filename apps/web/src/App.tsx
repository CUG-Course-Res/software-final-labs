import { useEffect, useState } from "react";

type ApiStatus = "checking" | "available" | "unavailable";

const apiUrl = import.meta.env.VITE_API_URL ?? "http://127.0.0.1:3000";

function App() {
  const [apiStatus, setApiStatus] = useState<ApiStatus>("checking");

  useEffect(() => {
    const controller = new AbortController();

    fetch(`${apiUrl}/health`, { signal: controller.signal })
      .then((response) => {
        setApiStatus(response.ok ? "available" : "unavailable");
      })
      .catch(() => {
        setApiStatus("unavailable");
      });

    return () => controller.abort();
  }, []);

  const statusText = {
    checking: "检查中",
    available: "API 可用",
    unavailable: "API 未连接",
  }[apiStatus];

  return (
    <main className="page">
      <section className="panel">
        <p className="eyebrow">Software Engineering Project</p>
        <h1>互感器二次压降检测仪检定信息管理系统</h1>
        <p className="status" data-status={apiStatus}>
          {statusText}
        </p>
      </section>
    </main>
  );
}

export default App;
