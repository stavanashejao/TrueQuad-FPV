// A disposable, single-threaded local runtime. No network model downloads.
let pipe, kind, TextStreamer;
async function open(pack) {
  const head = await pack.slice(0, 4096).text();
  const index = head.indexOf("\n");
  const [id, sizes] = JSON.parse(head.slice(0, index));
  if (!["qwen", "whisper"].includes(id) || index < 0)
    throw Error("Invalid pack");
  let offset = index + 1;
  const blobs = new Map();
  for (const [name, size] of Object.entries(sizes)) {
    if (
      !Number.isSafeInteger(size) ||
      size <= 0 ||
      size > 2147483647 ||
      name.includes("..")
    )
      throw Error("Invalid size");
    blobs.set("/models/" + id + "/" + name, pack.slice(offset, offset + size));
    offset += size;
  }
  if (offset !== pack.size) throw Error("Incomplete pack");
  const runtime = "/inference/transformers.min.js";
  const {
    pipeline,
    env,
    TextStreamer: Stream,
  } = await import(/* @vite-ignore */ runtime);
  TextStreamer = Stream;
  env.allowRemoteModels = false;
  env.allowLocalModels = true;
  env.localModelPath = "/models/";
  env.useBrowserCache = false;
  env.useCustomCache = true;
  env.customCache = {
    match: async (url) => {
      const b = blobs.get(url);
      return b
        ? new Response(b, { headers: { "Content-Length": String(b.size) } })
        : undefined;
    },
    put: async () => {},
  };
  env.backends.onnx.wasm.numThreads = 1;
  env.backends.onnx.wasm.wasmPaths = self.location.origin + "/inference/";
  kind = id;
  pipe = await pipeline(
    id === "whisper" ? "automatic-speech-recognition" : "text-generation",
    id,
    {
      device: "wasm",
      // Force streamed reads for large tensors in Chromium.
      progress_callback: () => {},
      use_external_data_format: id === "qwen",
      session_options: { graphOptimizationLevel: "disabled" },
      dtype: id === "whisper" ? "q8" : "q4",
      local_files_only: true,
    },
  );
}
self.onmessage = async ({ data }) => {
  try {
    if (!pipe) await open(data.pack);
    if (kind === "whisper") {
      const output = await pipe(data.audio, {
        max_new_tokens: 20,
        do_sample: false,
      });
      self.postMessage({ voice: output.text });
    } else {
      const messages = [
        {
          role: "system",
          content:
            "Explain the simulated observation in one sentence. No real settings or commands. /no_think",
        },
        ...data.history,
        {
          role: "user",
          content: data.evidence + "\n" + data.question + " /no_think",
        },
      ];
      const prompt = pipe.tokenizer.apply_chat_template(messages, {
        tokenize: false,
        add_generation_prompt: true,
        enable_thinking: false,
      });
      const [out] = await pipe(prompt, {
        max_new_tokens: 40,
        streamer: new TextStreamer(pipe.tokenizer, {
          skip_prompt: true,
          callback_function: () => {},
          token_callback_function: () => self.postMessage({ progress: true }),
        }),
        do_sample: false,
        return_full_text: false,
      });
      const reply = out.generated_text
        .replace(/<think>[\s\S]*?(<\/think>|$)/g, "")
        .trim();
      self.postMessage({
        reply: reply || "No explanation available. Try a shorter question.",
      });
    }
  } catch (e) {
    self.postMessage({ error: String(e.message).slice(0, 260) });
  }
};
