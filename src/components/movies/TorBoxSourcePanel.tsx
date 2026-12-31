import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Link2, Play, Search, Unplug } from "lucide-react";

type Pairing = {
  ticket: string;
  app: string;
  code: string;
  interval: number;
  lifetime: number;
};

type ApiResult = {
  connected?: boolean;
  ticket?: string;
  app?: string;
  code?: string;
  interval?: number;
  lifetime?: number;
  url?: string | null;
  miss?: string;
  error?: string;
};

async function pstreamPost(payload: Record<string, unknown>): Promise<ApiResult> {
  const response = await fetch("/api/pstream", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    cache: "no-store",
  });
  const data = (await response.json().catch(() => ({}))) as ApiResult;
  if (!response.ok) throw new Error(data.error || `P-Stream returned HTTP ${response.status}`);
  return data;
}

export function TorBoxSourcePanel({
  title,
  tmdbId,
  year,
  onPlay,
}: {
  title: string;
  tmdbId: number;
  year: number;
  onPlay: (url: string) => void;
}) {
  const [connected, setConnected] = useState(false);
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [pairing, setPairing] = useState<Pairing | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    pstreamPost({ action: "status" })
      .then((data) => {
        if (active) setConnected(Boolean(data.connected));
      })
      .catch((error: Error) => {
        if (active) setMessage(error.message);
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!pairing) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      if (stopped) return;
      try {
        const result = await pstreamPost({ action: "poll", ticket: pairing.ticket });
        if (result.connected) {
          setConnected(true);
          setPairing(null);
          setMessage("TorBox connected. You can now look for a playable source.");
          toast.success("TorBox connected");
          return;
        }
      } catch (error) {
        if (!stopped) {
          setPairing(null);
          setMessage((error as Error).message);
        }
        return;
      }
      if (!stopped) timer = setTimeout(poll, Math.max(2000, pairing.interval * 1000));
    };
    timer = setTimeout(poll, Math.max(2000, pairing.interval * 1000));
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [pairing]);

  const connect = async () => {
    setBusy(true);
    setMessage("");
    try {
      const result = await pstreamPost({ action: "start", discover: true });
      if (!result.ticket || !result.code || !result.app) {
        throw new Error("TorBox did not return a device approval code.");
      }
      setPairing({
        ticket: result.ticket,
        app: result.app,
        code: result.code,
        interval: result.interval || 5,
        lifetime: result.lifetime || 600,
      });
    } catch (error) {
      setMessage((error as Error).message);
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const disconnect = async () => {
    setBusy(true);
    try {
      await pstreamPost({ action: "disconnect" });
      setConnected(false);
      setPairing(null);
      setMessage("TorBox disconnected.");
    } catch (error) {
      setMessage((error as Error).message);
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const findSource = async () => {
    setBusy(true);
    setMessage("Checking your TorBox account for a matching playable file…");
    try {
      const result = await pstreamPost({
        action: "resolve",
        media: { type: "movie", id: tmdbId },
        title,
        year,
        quality: 1080,
        minimum: 360,
      });
      if (!result.url) {
        throw new Error(
          result.miss
            ? `No matching cached file was found (stage: ${result.miss}).`
            : "No playable file was found in the connected TorBox account.",
        );
      }
      const query = result.url.startsWith("?") ? result.url.slice(1) : result.url;
      onPlay(`/api/pstream?${query}`);
      setMessage("A playable source was found. Starting playback…");
      toast.success("TorBox source found");
    } catch (error) {
      setMessage((error as Error).message);
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mt-4 rounded-2xl border border-primary/25 bg-primary/[0.045] p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Link2 className="size-4 text-primary" />
            TorBox source finder
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Search your own connected TorBox account for an available cached copy.
          </p>
        </div>
        {connected ? (
          <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-medium text-emerald-400">
            Connected
          </span>
        ) : (
          <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[10px] text-muted-foreground">
            {checking ? "Checking…" : "Not connected"}
          </span>
        )}
      </div>

      {pairing ? (
        <div className="mt-3 rounded-xl border border-white/10 bg-black/20 p-3">
          <p className="text-xs text-muted-foreground">Open TorBox and approve this device using the code:</p>
          <div className="my-2 text-center text-2xl font-bold tracking-[0.22em] text-foreground">
            {pairing.code}
          </div>
          <a
            href={pairing.app}
            target="_blank"
            rel="noreferrer"
            className="inline-flex text-xs font-medium text-primary underline underline-offset-4"
          >
            Open TorBox device approval
          </a>
          <p className="mt-2 text-[10px] text-muted-foreground">
            Waiting for approval. This code expires in about {Math.ceil(pairing.lifetime / 60)} minutes.
          </p>
        </div>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-2">
        {!connected ? (
          <Button size="sm" className="h-9 rounded-full text-xs" disabled={busy || checking} onClick={connect}>
            <Link2 className="size-3.5" />
            {busy ? "Connecting…" : "Connect TorBox"}
          </Button>
        ) : (
          <>
            <Button size="sm" className="h-9 rounded-full text-xs" disabled={busy} onClick={findSource}>
              <Search className="size-3.5" />
              {busy ? "Searching…" : "Find playable source"}
            </Button>
            <Button size="sm" variant="ghost" className="h-9 rounded-full text-xs" disabled={busy} onClick={disconnect}>
              <Unplug className="size-3.5" /> Disconnect
            </Button>
          </>
        )}
      </div>

      {message ? <p className="mt-2 break-words text-[11px] text-muted-foreground">{message}</p> : null}
      <p className="mt-2 text-[10px] text-muted-foreground">
        D4 MOVIES does not provide a shared TorBox account. You connect your own account; a missing cached file will not be queued automatically.
      </p>
    </section>
  );
}
