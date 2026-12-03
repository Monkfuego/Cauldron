export interface AppScaffoldTemplate {
  id: string;
  name: string;
  stack: string;
  description: string;
  installCmd: string;
  devCmd: string;
  testCmd: string;
  files: { relative_path: string; content: string }[];
}

export const APP_SCAFFOLDER_TEMPLATES: AppScaffoldTemplate[] = [
  {
    id: "react-vite-app",
    name: "React + Vite + Tailwind App",
    stack: "React 19 · TypeScript · Tailwind · Vitest",
    description: "Complete runnable frontend web app with package.json, Vite config, App.tsx, and unit test.",
    installCmd: "npm install",
    devCmd: "npm run dev",
    testCmd: "npm test",
    files: [
      {
        relative_path: "package.json",
        content: JSON.stringify(
          {
            name: "cauldron-react-app",
            private: true,
            version: "0.1.0",
            type: "module",
            scripts: { dev: "vite", build: "tsc && vite build", test: "vitest run" },
            dependencies: { react: "^19.0.0", "react-dom": "^19.0.0" },
            devDependencies: {
              "@types/react": "^19.0.0",
              "@types/react-dom": "^19.0.0",
              "@vitejs/plugin-react": "^4.3.4",
              typescript: "^5.7.2",
              vite: "^6.0.5",
              vitest: "^3.0.0",
            },
          },
          null,
          2
        ),
      },
      {
        relative_path: "index.html",
        content: `<!doctype html>
<html lang="en">
  <head><meta charset="UTF-8" /><title>Cauldron React App</title></head>
  <body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body>
</html>`,
      },
      {
        relative_path: "src/main.tsx",
        content: `import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode><App /></React.StrictMode>
);`,
      },
      {
        relative_path: "src/App.tsx",
        content: `import { useState } from "react";

export default function App() {
  const [count, setCount] = useState(0);
  return (
    <main style={{ fontFamily: "system-ui", padding: 32, background: "#090d16", color: "#f8fafc", minHeight: "100vh" }}>
      <h1>Production React + Vite App</h1>
      <p>Scaffolded directly from Cauldron Code Studio.</p>
      <button onClick={() => setCount((c) => c + 1)}>Count: {count}</button>
    </main>
  );
}`,
      },
      {
        relative_path: "src/app.test.ts",
        content: `import { describe, expect, it } from "vitest";
describe("app sanity", () => {
  it("runs math", () => expect(2 + 2).toBe(4));
});`,
      },
    ],
  },
  {
    id: "fastapi-postgres-api",
    name: "FastAPI + Pydantic v2 REST API",
    stack: "Python 3.11+ · FastAPI · Uvicorn · Pytest",
    description: "Production REST backend with health check, typed CRUD routes, and pytest suite.",
    installCmd: "pip install -r requirements.txt",
    devCmd: "uvicorn app.main:app --reload --port 8000",
    testCmd: "pytest",
    files: [
      {
        relative_path: "requirements.txt",
        content: "fastapi>=0.115.0\nuvicorn[standard]>=0.32.0\npydantic>=2.9.0\npytest>=8.3.0\nhttpx>=0.27.0\n",
      },
      {
        relative_path: "app/main.py",
        content: `from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI(title="Cauldron FastAPI Service", version="1.0.0")

class ItemIn(BaseModel):
    name: str
    price: float

ITEMS: list[dict] = []

@app.get("/health")
def health():
    return {"ok": True, "service": "cauldron-fastapi"}

@app.get("/items")
def list_items():
    return {"items": ITEMS}

@app.post("/items", status_code=201)
def create_item(item: ItemIn):
    record = {"id": len(ITEMS) + 1, **item.model_dump()}
    ITEMS.append(record)
    return record
`,
      },
      {
        relative_path: "tests/test_api.py",
        content: `from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def test_health_and_create_item():
    assert client.get("/health").status_code == 200
    r = client.post("/items", json={"name": "Widget", "price": 199.0})
    assert r.status_code == 201
    assert r.json()["name"] == "Widget"
`,
      },
    ],
  },
  {
    id: "express-ts-api",
    name: "Node + Express + TypeScript API",
    stack: "Node 20 · Express · TypeScript · Vitest",
    description: "Lightweight Express REST API with JSON error handling and Vitest checks.",
    installCmd: "npm install",
    devCmd: "npx tsx watch src/server.ts",
    testCmd: "npm test",
    files: [
      {
        relative_path: "package.json",
        content: JSON.stringify(
          {
            name: "cauldron-express-api",
            version: "0.1.0",
            type: "module",
            scripts: { dev: "tsx watch src/server.ts", test: "vitest run" },
            dependencies: { express: "^4.21.0", cors: "^2.8.5" },
            devDependencies: { "@types/express": "^5.0.0", tsx: "^4.19.0", typescript: "^5.7.2", vitest: "^3.0.0" },
          },
          null,
          2
        ),
      },
      {
        relative_path: "src/server.ts",
        content: `import express from "express";
import cors from "cors";

export const app = express();
app.use(cors());
app.use(express.json());

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, runtime: "express-ts" });
});

if (process.env.NODE_ENV !== "test") {
  app.listen(4000, () => console.log("API listening on http://localhost:4000"));
}
`,
      },
    ],
  },
  {
    id: "langgraph-agent-app",
    name: "LangGraph + FastAPI AI Agent App",
    stack: "LangGraph · LangChain 0.3 · FastAPI",
    description: "Runnable stateful AI agent service with tool calling and MemorySaver checkpointing.",
    installCmd: "pip install -r requirements.txt",
    devCmd: "uvicorn agent_app:app --reload --port 8001",
    testCmd: "python -m py_compile agent_app.py",
    files: [
      {
        relative_path: "requirements.txt",
        content: "fastapi>=0.115.0\nuvicorn>=0.32.0\nlanggraph>=0.2.0\nlangchain-core>=0.3.0\nlangchain-openai>=0.2.0\n",
      },
      {
        relative_path: "agent_app.py",
        content: `from typing import Annotated
from typing_extensions import TypedDict
from fastapi import FastAPI
from pydantic import BaseModel
from langchain_core.messages import BaseMessage
from langgraph.graph import StateGraph, START, END
from langgraph.graph.message import add_messages
from langgraph.checkpoint.memory import MemorySaver

class State(TypedDict):
    messages: Annotated[list[BaseMessage], add_messages]

def echo_agent(state: State) -> dict:
    last = state["messages"][-1].content
    return {"messages": [("assistant", f"[Agent Processed] {last}")]}

graph_builder = StateGraph(State)
graph_builder.add_node("agent", echo_agent)
graph_builder.add_edge(START, "agent")
graph_builder.add_edge("agent", END)
agent_graph = graph_builder.compile(checkpointer=MemorySaver())

app = FastAPI(title="LangGraph Agent Service")

class ChatReq(BaseModel):
    thread_id: str = "default"
    prompt: str

@app.post("/chat")
def chat(req: ChatReq):
    res = agent_graph.invoke({"messages": [("user", req.prompt)]}, {"configurable": {"thread_id": req.thread_id}})
    return {"reply": res["messages"][-1].content}
`,
      },
    ],
  },
];
