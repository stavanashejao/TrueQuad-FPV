// Only explanation and inspection actions are exposed here. Never pass a tune setter.
export function command(text) {
  const s = text
    .toLowerCase()
    .replace(/[^a-z ]/g, " ")
    .trim()
    .replace(/\s+/g, " ");
  return {
    __proto__: null,
    "show tracking": "tracking",
    "show vibration": "vibration",
    "show motors": "output",
    "show spectrum": "spectrum",
    "show rpm": "rpm",
    "read advice": "read",
    stop: "stop",
    "explain p": "p",
    "explain i": "i",
    "explain d": "d",
    "explain feed forward": "ff",
    "explain feedforward": "ff",
  }[s];
}
const packs = {};
export function assistant(box, m, evidence, channel) {
  const host = document.createElement("details");
  host.innerHTML =
    '<summary>Voice lessons & offline assistant</summary><div class="choices"></div><p>Optional local packs · Whisper Tiny English (42 MB) for spoken commands or Qwen3 1.7B (2.16 GB) for questions on high-memory devices. Select a trusted .apex file. Processing may be slow. Nothing is uploaded.</p><label>Model pack <input type="file"></label><p class="modelState"></p><div class="commands"></div><p role="status"></p>';
  box.append(host);
  const get = (s) => host.querySelector(s),
    status = get("[role=status]"),
    actions = get(".commands");
  let sound,
    worker,
    loaded,
    timer,
    stream,
    recorder,
    closed = false,
    pending = false,
    history = [],
    serial = 0;
  function stop(keep) {
    serial++;
    clearTimeout(timer);
    if (!keep || keep !== loaded) {
      worker?.terminate();
      worker = loaded = null;
    }
    pending = false;
    if (recorder?.state === "recording") recorder.stop();
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    sound?.pause();
    status.textContent = "";
  }
  const button = (parent, label, fn) => {
    const b = document.createElement("button");
    b.className = "btn";
    b.type = "button";
    b.textContent = label;
    b.onclick = fn;
    parent.append(b);
    return b;
  };
  const play = (k) => {
    sound?.pause();
    sound = new Audio("/audio/instructor/" + k + ".ogg");
    sound.volume = 0.7;
    sound.play().catch(() => {
      status.textContent = "Tap a lesson to enable sound.";
    });
  };
  const read = () =>
    play(
      m.propLoss || m.motorLoss
        ? "damage"
        : m.clip > 10
          ? "clip"
          : m.overshoot > 15
            ? "peak"
            : m.rise > 60
              ? "rise"
              : m.residual > 3
                ? "settle"
                : "steady",
    );
  const buttons = get(".choices");
  button(buttons, "Hear a tip", read);
  for (const k of ["p", "i", "d", "ff"])
    button(buttons, k.toUpperCase(), () => play(k));
  button(buttons, "Stop", stop);
  function run(id, data) {
    if (pending || !packs[id] || closed) return;
    loaded = id;
    pending = true;
    status.textContent = "Working offline · Stop cancels";
    worker ??= new Worker(new URL("./assistant-worker.js", import.meta.url), {
      type: "module",
    });
    worker.onerror = () => {
      stop();
      status.textContent =
        "Model unavailable. Check memory and the local pack.";
    };
    const resetTimeout = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        stop();
        status.textContent =
          "Time limit reached. Local lessons remain available.";
      }, 240000);
    };
    let tokens = 0;
    worker.onmessage = ({ data: r }) => {
      if (r.progress) {
        resetTimeout();
        status.textContent =
          "Writing offline · " + ++tokens + " tokens · Stop cancels";
        return;
      }
      pending = false;
      clearTimeout(timer);
      if (r.error) {
        stop();
        status.textContent = r.error;
        return;
      }
      if (id === "qwen") {
        history.push(
          { role: "user", content: data.question },
          { role: "assistant", content: r.reply },
        );
        history = history.slice(-4);
        status.textContent = "Qwen3 · check against the graph · " + r.reply;
      } else {
        const k = command(r.voice);
        status.textContent =
          "Heard “" +
          r.voice.trim() +
          "”" +
          (k ? "" : " · Try one of the listed commands.");
        if (k === "read") read();
        else if (k === "stop") stop();
        else if (["p", "i", "d", "ff"].includes(k)) play(k);
        else if (k) channel(k);
      }
    };
    resetTimeout();
    worker.postMessage({ pack: packs[id], ...data });
  }
  async function listen() {
    if (pending || stream) return;
    const token = serial;
    try {
      sound?.pause();
      const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (token !== serial) {
        mic.getTracks().forEach((t) => t.stop());
        return;
      }
      stream = mic;
      const chunks = [];
      recorder = new MediaRecorder(mic);
      recorder.ondataavailable = (e) => chunks.push(e.data);
      recorder.onstop = async () => {
        mic.getTracks().forEach((t) => t.stop());
        if (token !== serial) return;
        stream = null;
        try {
          const pcm = await new OfflineAudioContext(
            1,
            16000,
            16000,
          ).decodeAudioData(await new Blob(chunks).arrayBuffer());
          if (token === serial)
            run("whisper", { audio: pcm.getChannelData(0) });
        } catch {
          status.textContent = "Could not decode the microphone recording.";
        }
      };
      recorder.start();
      status.textContent = "Listening for four seconds…";
      timer = setTimeout(() => {
        if (recorder.state === "recording") recorder.stop();
      }, 4000);
    } catch {
      stop();
      status.textContent = "Microphone unavailable or permission denied.";
    }
  }
  function redraw() {
    actions.replaceChildren();
    get(".modelState").textContent =
      Object.keys(packs).join(" · ") ||
      "No model loaded. Piper lessons work immediately.";
    if (packs.whisper) {
      button(actions, "Speak command", () => {
        if (!pending) {
          stop("whisper");
          listen();
        }
      });
      actions.append(
        " Show tracking, show motors, show vibration, show spectrum, read advice, explain P, I or D.",
      );
    }
    if (packs.qwen) {
      const q = document.createElement("input");
      q.placeholder = "Ask about this response";
      q.maxLength = 220;
      q.setAttribute("aria-label", q.placeholder);
      actions.append(q);
      button(actions, "Ask Qwen3", () => {
        if (!pending && q.value.trim()) {
          stop("qwen");
          run("qwen", { question: q.value.trim(), evidence, history });
        }
      });
    }
    if (Object.keys(packs).length)
      button(actions, "Unload packs", () => {
        stop();
        delete packs.qwen;
        delete packs.whisper;
        history = [];
        redraw();
      });
  }
  get("input").onchange = async (e) => {
    stop();
    const f = e.target.files[0];
    if (!f) return;
    try {
      const [key] = JSON.parse((await f.slice(0, 1024).text()).split("\n")[0]);
      if (!["whisper", "qwen"].includes(key)) throw Error();
      packs[key] = f;
      redraw();
    } catch {
      status.textContent = "Select a valid TrueQuad model pack.";
    }
    e.target.value = "";
  };
  redraw();
  return () => {
    closed = true;
    stop();
  };
}
