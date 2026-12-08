import React from 'react';

export type NodeDetail = {
  uuid: string;
  token: string;
  name: string;
  cpu_name: string;
  virtualization: string;
  arch: string;
  cpu_cores: number;
  os: string;
  gpu_name: string;
  ipv4: string;
  ipv6: string;
  region: string;
  mem_total: number;
  swap_total: number;
  disk_total: number;
  version: string;
  weight: number;
  price: number;
  remark: string | undefined;
  public_remark: string;
  group: string | undefined;
  billing_cycle: number;
  expired_at: string;
  created_at: string;
  updated_at: string;
  [key: string]: any; 
};

interface NodeDetailsContextType {
  nodeDetail: NodeDetail[] | [];
  isLoading: boolean;
  error: string | null;
  refresh: () => void;
}
const NodeDetailsContext = React.createContext<NodeDetailsContextType | undefined>(undefined);
const RefreshContext = React.createContext<() => void>(() => {});
export const useNodeRefresh = () => React.useContext(RefreshContext);

function reconcileNodes(previous: NodeDetail[], incoming: NodeDetail[]) {
  const byId = new Map(previous.map(node => [node.uuid, node]));
  const next = incoming.map(node => {
    const old = byId.get(node.uuid);
    if (!old) return node;
    const keys = Object.keys(node);
    return keys.length === Object.keys(old).length && keys.every(key => old[key] === node[key])
      ? old : node;
  });
  return next.length === previous.length && next.every((node, i) => node === previous[i])
    ? previous : next;
}

export function NodeDetailsProvider({ children, poll = false }: { children: React.ReactNode; poll?: boolean }) {
  const [nodeDetail, setNodeDetail] = React.useState<NodeDetail[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const request = React.useRef<AbortController | null>(null);

  const refresh = React.useCallback(async () => {
    request.current?.abort();
    if (poll && (document.hidden || !document.hasFocus())) return;
    const controller = new AbortController();
    request.current = controller;
    try {
      const response = await fetch("/api/admin/client/list", { signal: controller.signal });
      if (!response.ok) throw new Error("HTTP " + response.status);
      const data = await response.json();
      if (!Array.isArray(data)) throw new Error("Invalid node list");
      if (!controller.signal.aborted) {
        setNodeDetail(previous => reconcileNodes(previous, data));
        setError(null);
      }
    } catch (e) {
      if (!controller.signal.aborted) setError(String(e));
    } finally {
      if (request.current === controller) {
        request.current = null;
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }
  }, [poll]);

  React.useEffect(() => {
    let timer: number | undefined;
    function sync() {
      if (poll && (document.hidden || !document.hasFocus())) {
        window.clearInterval(timer);
        timer = undefined;
        request.current?.abort();
        return;
      }
      if (timer !== undefined) return;
      void refresh();
      if (poll) timer = window.setInterval(() => {
        if (!document.hidden && document.hasFocus() && !request.current) void refresh();
      }, 5000);
    }
    sync();
    if (poll) {
      document.addEventListener("visibilitychange", sync);
      window.addEventListener("focus", sync);
      window.addEventListener("blur", sync);
    }
    return () => {
      window.removeEventListener("focus", sync);
      window.removeEventListener("blur", sync);
      document.removeEventListener("visibilitychange", sync);
      window.clearInterval(timer);
      request.current?.abort();
    };
  }, [poll, refresh]);

  return (
    <RefreshContext.Provider value={refresh}>
      <NodeDetailsContext.Provider value={{ nodeDetail, isLoading, error, refresh }}>
        {children}
      </NodeDetailsContext.Provider>
    </RefreshContext.Provider>
  );
}

export const useNodeDetails = () => {
    const context = React.useContext(NodeDetailsContext);
    if (context === undefined) {
        throw new Error("useNodeDetails must be used within a NodeDetailsProvider");
    }
    return context;
};
