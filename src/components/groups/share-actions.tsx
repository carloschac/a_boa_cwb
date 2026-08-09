"use client";

import { useState } from "react";

export function ShareActions({ url, text = "Veja o resultado do nosso rolê" }: { url: string; text?: string }) {
  const [message, setMessage] = useState("");
  async function share() {
    if (navigator.share) await navigator.share({ title: "A Boa CWB", text, url });
    else await navigator.clipboard.writeText(url);
    setMessage("Link copiado/compartilhado!");
  }
  return <div><button className="primary-action min-h-11 rounded-lg px-4" onClick={share} type="button">Compartilhar</button>{message && <p className="mt-2 text-sm text-emerald-400" role="status">{message}</p>}</div>;
}
