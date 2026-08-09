import { Search } from "lucide-react";

export function SearchInput({
  defaultValue = "",
  action = "/explorar",
  placeholder = "Busque eventos, lugares, bairros...",
}: {
  defaultValue?: string;
  action?: string;
  placeholder?: string;
}) {
  return (
    <form action={action} className="relative flex w-full gap-2" method="get">
      <label className="sr-only" htmlFor={`public-search-${action}`}>
        Buscar
      </label>
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-neutral-500"
      />
      <input
        className="input-control h-12 min-w-0 flex-1 rounded-xl pr-4 pl-12 text-base outline-none"
        defaultValue={defaultValue}
        id={`public-search-${action}`}
        name="q"
        placeholder={placeholder}
      />
      <button
        className="primary-action min-h-12 rounded-xl px-5 font-semibold focus-visible:outline-none"
        type="submit"
      >
        Buscar
      </button>
    </form>
  );
}
