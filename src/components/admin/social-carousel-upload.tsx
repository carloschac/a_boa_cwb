"use client";

import { useEffect, useRef, useState } from "react";
type Preview = { file: File; url: string };

export function SocialCarouselUpload() {
  const [previews, setPreviews] = useState<Preview[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => () => previews.forEach((preview) => URL.revokeObjectURL(preview.url)), [previews]);
  function replaceFiles(files: File[]) {
    const transfer = new DataTransfer(); files.forEach((file) => transfer.items.add(file));
    if (inputRef.current) inputRef.current.files = transfer.files;
    previews.forEach((preview) => URL.revokeObjectURL(preview.url));
    setPreviews(files.map((file) => ({ file, url: URL.createObjectURL(file) })));
  }
  return <div className="grid gap-3 sm:col-span-2"><label className="grid gap-2 text-sm font-medium"><span>Imagens do carrossel (JPEG, PNG ou WebP; até 8)</span><input ref={inputRef} accept="image/jpeg,image/png,image/webp" className="rounded-md border border-neutral-700 bg-neutral-950 p-3 focus-visible:ring-2 focus-visible:ring-orange-500" multiple name="images" required type="file" onChange={(event) => replaceFiles([...(event.target.files ?? [])].slice(0, 8))} /></label>
    {previews.length > 0 && <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Preview dos slides">{previews.map((preview, index) => <figure className="rounded-lg border border-neutral-800 p-2" key={`${preview.file.name}-${index}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="aspect-square w-full rounded object-cover" src={preview.url} alt={`Slide ${index + 1}: ${preview.file.name}`} /><figcaption className="mt-2 truncate text-xs text-neutral-400">{index + 1}. {preview.file.name}</figcaption><div className="mt-2 flex justify-center gap-1"><button aria-label={`Mover ${preview.file.name} para a esquerda`} className="min-h-9 rounded border border-neutral-700 px-2 disabled:opacity-30" disabled={index === 0} type="button" onClick={() => { const files = previews.map(({ file }) => file); [files[index - 1], files[index]] = [files[index]!, files[index - 1]!]; replaceFiles(files); }}>←</button><button aria-label={`Remover ${preview.file.name}`} className="min-h-9 rounded border border-red-800 px-2 text-red-300" type="button" onClick={() => replaceFiles(previews.filter((_, itemIndex) => itemIndex !== index).map(({ file }) => file))}>Remover</button><button aria-label={`Mover ${preview.file.name} para a direita`} className="min-h-9 rounded border border-neutral-700 px-2 disabled:opacity-30" disabled={index === previews.length - 1} type="button" onClick={() => { const files = previews.map(({ file }) => file); [files[index], files[index + 1]] = [files[index + 1]!, files[index]!]; replaceFiles(files); }}>→</button></div>
    </figure>)}</div>}<p className="text-xs text-neutral-400">A ordem exibida será preservada no processamento. Use os botões para reordenar ou remover slides.</p></div>;
}
